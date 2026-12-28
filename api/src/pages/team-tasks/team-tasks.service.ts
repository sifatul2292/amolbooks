import { createHash } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { prepareCandidates, rankSearch } from '../product/product-search.util';
import { StaffActivityService } from '../staff-activity/staff-activity.service';

export const TASK_TYPES = ['video', 'post', 'ads', 'orders', 'stock', 'website', 'other'];
// The two owners share the Super Admin account, so they are people of their own
// here. The ids are fixed: tasks keep them.
const OWNER_ROLE = 'super_admin';
export const OWNERS = [
  { id: '51fa70000000000000000001', name: 'Sifat' },
  { id: '51fa70000000000000000002', name: 'Ridom' },
];
const STATUSES = ['todo', 'doing', 'done'];
const REPEATS = ['daily', 'workdays', 'weekly'];
const MAX_BOOKS = 10;
const MAX_VIDEOS = 50;
const MAX_STEPS = 20;
const COPIES_CHECK_MS = 60 * 1000;
// Copies are made when someone opens the page; after a longer gap older days stay empty.
const MAX_CATCH_UP_DAYS = 62;
const UPCOMING_DAYS = 7;
const BOOK_CACHE_MS = 2 * 60 * 1000;
const FRIDAY = 5;

export interface TaskActor {
  _id: Types.ObjectId;
  name: string;
  owner: boolean;
  /** Owners, and employees an owner has allowed, see everyone's tasks. */
  seeAll: boolean;
}

export const isDay = (value: any): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
  new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
/** Today in Bangladesh (UTC+6, no daylight saving). */
export const dhakaToday = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
export const shiftDay = (day: string, days: number) => {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay();

export function repeatsOn(routine: { repeat: string; anchorDate: string }, day: string): boolean {
  if (routine.repeat === 'daily') return true;
  if (routine.repeat === 'workdays') return weekday(day) !== FRIDAY;
  return weekday(day) === weekday(routine.anchorDate);
}

@Injectable()
export class TeamTasksService {
  private copiesChecked = { day: '', at: 0 };
  private books: { at: number; list: any[]; search: ReturnType<typeof prepareCandidates> } = null;

  constructor(
    @InjectModel('TeamTask') private readonly tasks: Model<any>,
    @InjectModel('TeamRoutine') private readonly routines: Model<any>,
    @InjectModel('TeamTaskAccess') private readonly access: Model<any>,
    @InjectModel('Admin') private readonly admins: Model<any>,
    @InjectModel('Product') private readonly products: Model<any>,
    @InjectModel('SpecialPackage') private readonly packages: Model<any>,
    private readonly staff: StaffActivityService,
    @InjectModel('TeamBook') private readonly workingBooks: Model<any>,
  ) {}

  /** A day's tasks; today also brings unfinished earlier ones and the coming week. */
  async day(date: string | undefined, admin: any, as?: string) {
    const today = dhakaToday();
    const day = date || today;
    if (!isDay(day)) throw new BadRequestException('Choose a valid date.');
    const actor = await this.actor(admin, as);
    await this.makeCopies(today);
    const mine = this.visible(actor);
    const isToday = day === today;
    const [due, finished, open, upcoming, people, monthDone]: any[] = await Promise.all([
      this.tasks.find({ ...mine, dueDate: day }).sort({ createdAt: 1 }).lean(),
      this.tasks.find({ ...mine, doneDate: day, dueDate: { $ne: day } }).sort({ doneAt: 1 }).lean(),
      isToday
        ? this.tasks.find({ ...mine, status: { $ne: 'done' }, dueDate: { $lt: today } }).sort({ dueDate: 1 }).limit(500).lean()
        : [],
      isToday
        ? this.tasks
            .find({ ...mine, status: { $ne: 'done' }, dueDate: { $gt: today, $lte: shiftDay(today, UPCOMING_DAYS) } })
            .sort({ dueDate: 1 })
            .limit(50)
            .lean()
        : [],
      this.people(),
      this.tasks
        .find({ ...mine, doneDate: { $gte: today.slice(0, 8) + '01', $lte: today } })
        .select('type quantity')
        .lean(),
    ]);
    const routines = await this.routinesOf([...due, ...finished, ...open, ...upcoming]);
    const late = open.filter((task) => this.stillLate(task, routines, today));
    const show = (list: any[]) => list.map((task) => this.view(task, routines, actor, today));
    return {
      success: true,
      data: {
        today,
        date: day,
        me: { id: String(actor._id), name: actor.name, owner: actor.owner, seeAll: actor.seeAll },
        owners: actor.owner ? OWNERS : [],
        people: actor.owner
          ? await this.withAccess(people)
          : people.filter((person) => actor.seeAll || person.id === String(actor._id)),
        tasks: show([...late, ...due, ...finished]),
        upcoming: show(upcoming),
        month: {
          done: monthDone.length,
          videos: monthDone.reduce((sum, task) => sum + (task.type === 'video' ? task.quantity || 1 : 0), 0),
        },
      },
    };
  }

  /** How many of a person's own tasks wait today, late ones included: the number in the admin menu. */
  async openCount(admin: any, as?: string) {
    const today = dhakaToday();
    // The menu asks every few seconds; today's copies of repeating tasks need a look once a minute.
    if (this.copiesChecked.day !== today || Date.now() - this.copiesChecked.at > COPIES_CHECK_MS) {
      this.copiesChecked = { day: today, at: Date.now() };
      await this.makeCopies(today);
    }
    const actor = await this.actor(admin, as);
    const open: any[] = await this.tasks
      .find({ 'assignee._id': actor._id, status: { $ne: 'done' }, dueDate: { $lte: today } })
      .select('dueDate routine')
      .limit(500)
      .lean();
    const past = open.filter((task) => task.dueDate < today);
    const routines = await this.routinesOf(past);
    const late = past.filter((task) => this.stillLate(task, routines, today)).length;
    return { open: open.length - past.length + late, late, stamp: await this.stamp() };
  }

  /** Changes with any task or working book, so an open Team Tasks page knows when to read again. */
  private async stamp() {
    const latest = (model: Model<any>) => model.findOne({}).sort({ updatedAt: -1 }).select('updatedAt').lean();
    const [task, book, tasks, bookCount]: any[] = await Promise.all([
      latest(this.tasks),
      latest(this.workingBooks),
      this.tasks.estimatedDocumentCount(),
      this.workingBooks.estimatedDocumentCount(),
    ]);
    const at = (row: any) => (row?.updatedAt ? new Date(row.updatedAt).getTime() : 0);
    return [at(task), tasks, at(book), bookCount].join('-');
  }

  /** A missed copy of a repeating task stays late only until its next copy is due. */
  private stillLate(task: any, routines: Map<string, any>, today: string) {
    const routine = task.routine && routines.get(String(task.routine));
    if (!routine) return true;
    for (let next = shiftDay(task.dueDate, 1), i = 0; next <= today && i < 7; next = shiftDay(next, 1), i++)
      if (repeatsOn(routine, next)) return false;
    return true;
  }

  async create(body: any, admin: any, as?: string) {
    const actor = await this.actor(admin, as);
    if (!actor.owner) throw new ForbiddenException('Only an owner can add tasks.');
    const requestId = body?.requestId;
    if (requestId !== undefined && !/^[\w-]{8,64}$/.test(String(requestId))) throw new BadRequestException('Unknown request.');
    // The page sends one id with a new task. The task's own id is made from it, so a repeated request cannot add it twice.
    const _id = requestId ? new Types.ObjectId(createHash('sha256').update(String(requestId)).digest('hex').slice(0, 24)) : new Types.ObjectId();
    const before = requestId && (await this.tasks.findById(_id).lean());
    if (before) return this.one(before, actor);
    const fields = await this.fields(body, actor);
    const dueDate = body?.dueDate || dhakaToday();
    if (!isDay(dueDate)) throw new BadRequestException('Choose a valid date.');
    const repeat = this.repeatOf(body);
    const createdBy = this.person(actor);
    const routine = repeat ? await this.startRoutine({ ...fields, createdBy }, repeat, dueDate) : null;
    try {
      const task = await this.tasks.create({
        _id, ...fields, createdBy, dueDate, routine: routine?._id || null,
      });
      return this.one(task.toObject(), actor);
    } catch (error) {
      // The same request arrived twice at once: the other one has added the task.
      const same = error?.code === 11000 && requestId && (await this.tasks.findById(_id).lean());
      if (!same) throw error;
      if (routine) await this.routines.deleteOne({ _id: routine._id });
      return this.one(same, actor);
    }
  }

  async update(id: string, body: any, admin: any, as?: string) {
    const actor = await this.actor(admin, as);
    const task = await this.find(id, actor);
    if (!this.canEdit(task, actor)) throw new ForbiddenException('This task belongs to someone else.');
    // `version` is what the form was opened with; saving over someone else's change takes a second press.
    if (body?.version && body.version !== this.versionOf(task))
      throw new ConflictException('Someone changed this task while you were editing. Press Save again to keep your version.');
    const fields = await this.fields(body, actor, task);
    const set: any = { ...fields };
    let routine: any = task.routine ? await this.routines.findById(task.routine).lean() : null;
    // An employee changes only this day's copy; how a task repeats is up to the owners.
    const repeat = actor.owner ? this.repeatOf(body) : routine?.active ? routine.repeat : '';
    const applyNext = actor.owner && body?.applyNext !== false;
    // The date of a repeating task belongs to its routine.
    if (!routine?.active && body?.dueDate !== undefined) {
      if (!isDay(body.dueDate)) throw new BadRequestException('Choose a valid date.');
      if (body.dueDate !== task.dueDate) {
        set.dueDate = body.dueDate;
        // Moved off its day, a copy of a stopped routine becomes a task of its own.
        set.routine = null;
        routine = null;
      }
    }
    const dueDate = set.dueDate || task.dueDate;
    if (!repeat) {
      if (routine?.active) await this.routines.updateOne({ _id: routine._id }, { $set: { active: false } });
    } else if (!routine) {
      routine = await this.startRoutine({ ...fields, createdBy: task.createdBy }, repeat, dueDate);
      set.routine = routine._id;
    } else {
      const change: any = { repeat, active: true };
      if (!routine.active) change.lastDate = this.copiedUntil(dueDate);
      if (!routine.active || repeat !== routine.repeat) change.anchorDate = dueDate;
      if (applyNext) {
        Object.assign(change, fields);
        await this.tasks.updateMany(
          { routine: routine._id, dueDate: { $gt: task.dueDate }, status: 'todo' },
          { $set: { ...fields, steps: this.freshSteps(fields.steps) } },
        );
        change.steps = this.freshSteps(fields.steps);
      }
      await this.routines.updateOne({ _id: routine._id }, { $set: change });
    }
    const saved = await this.tasks.findByIdAndUpdate(task._id, { $set: set }, { new: true, runValidators: true }).lean();
    if (!saved) throw new NotFoundException('This task was deleted.');
    return this.one(saved, actor);
  }

  async setStatus(id: string, body: any, admin: any, as?: string) {
    const actor = await this.actor(admin, as);
    const status = body?.status;
    if (!STATUSES.includes(status)) throw new BadRequestException('Unknown status.');
    const task = await this.find(id, actor);
    if (!this.canWork(task, actor)) throw new ForbiddenException('This task belongs to someone else.');
    const set: any = { status };
    if (status === 'done') {
      if (task.status !== 'done') {
        set.doneAt = new Date();
        set.doneDate = dhakaToday();
        set.doneBy = this.person(actor);
      }
      if (body?.link !== undefined) set.link = this.linkOf(body.link);
      if (task.type === 'video' && body?.quantity !== undefined) set.quantity = this.quantityOf(body.quantity);
    } else {
      Object.assign(set, { doneAt: null, doneDate: null, doneBy: null });
    }
    // Whoever picks up a task nobody has becomes its owner.
    if (!task.assignee && status !== 'todo') set.assignee = this.person(actor);
    const saved = await this.tasks.findByIdAndUpdate(task._id, { $set: set }, { new: true }).lean();
    if (!saved) throw new NotFoundException('This task was deleted.');
    return this.one(saved, actor);
  }

  /** Another day for a task of its own; a repeating task keeps its days. */
  async move(id: string, body: any, admin: any, as?: string) {
    const actor = await this.actor(admin, as);
    const task = await this.find(id, actor);
    if (!this.canEdit(task, actor)) throw new ForbiddenException('This task belongs to someone else.');
    if (!isDay(body?.dueDate)) throw new BadRequestException('Choose a valid date.');
    if (task.status === 'done') throw new BadRequestException('This task is already done.');
    const routine = task.routine ? await this.routines.findById(task.routine).lean() : null;
    if ((routine as any)?.active) throw new BadRequestException('A repeating task keeps its own days.');
    const saved = await this.tasks
      .findByIdAndUpdate(task._id, { $set: { dueDate: body.dueDate, routine: null } }, { new: true })
      .lean();
    if (!saved) throw new NotFoundException('This task was deleted.');
    return this.one(saved, actor);
  }

  async setStep(id: string, step: string, body: any, admin: any, as?: string) {
    const actor = await this.actor(admin, as);
    if (typeof body?.done !== 'boolean') throw new BadRequestException('Choose done or not done.');
    if (!/^[a-f\d]{24}$/i.test(String(step))) throw new BadRequestException('Unknown step.');
    const task = await this.find(id, actor);
    if (!this.canWork(task, actor)) throw new ForbiddenException('This task belongs to someone else.');
    // Only this step: two people can tick different ones at the same time.
    const saved = await this.tasks
      .findOneAndUpdate({ _id: task._id, 'steps._id': step }, { $set: { 'steps.$.done': body.done } }, { new: true })
      .lean();
    if (!saved) throw new NotFoundException('This step was removed.');
    return this.one(saved, actor);
  }

  async remove(id: string, stop: boolean, admin: any, as?: string) {
    const actor = await this.actor(admin, as);
    if (!actor.owner) throw new ForbiddenException('Only an owner can delete tasks.');
    const task = await this.find(id, actor);
    if (stop && task.routine) await this.routines.updateOne({ _id: task.routine }, { $set: { active: false } });
    await this.tasks.deleteOne({ _id: task._id });
    return { success: true, data: { id: String(task._id) } };
  }

  async setAccess(adminId: string, seeAll: any) {
    const person = (await this.people()).find((staff) => staff.id === String(adminId) && !staff.owner);
    if (!person) throw new BadRequestException('Choose an employee from the list.');
    if (typeof seeAll !== 'boolean') throw new BadRequestException('Choose on or off.');
    await this.access.updateOne({ admin: new Types.ObjectId(person.id) }, { $set: { seeAll } }, { upsert: true });
    return { success: true, data: { id: person.id, seeAll } };
  }

  /** Books and packages for the picker, spelling-tolerant; best sellers when nothing is typed. */
  async searchBooks(q: any) {
    const { list, search } = await this.bookList();
    const query = String(q || '').trim().slice(0, 100);
    if (!query) return { success: true, data: list.slice(0, 8) };
    const byId = new Map(list.map((book) => [book.productId, book]));
    return {
      success: true,
      data: rankSearch(search, query).slice(0, 12).map((id) => byId.get(String(id))),
    };
  }

  /** Copies of every repeating task up to today. Safe to run twice at once (unique index). */
  async makeCopies(today: string) {
    const waiting: any[] = await this.routines.find({ active: true, lastDate: { $lt: today } }).lean();
    if (!waiting.length) return;
    const staff = new Set((await this.people()).map((person) => person.id));
    for (const routine of waiting) {
      const oldest = shiftDay(today, 1 - MAX_CATCH_UP_DAYS);
      let day = shiftDay(routine.lastDate, 1);
      if (day < oldest) day = oldest;
      const assignee = routine.assignee && staff.has(String(routine.assignee._id)) ? routine.assignee : null;
      for (; day <= today; day = shiftDay(day, 1)) {
        if (!repeatsOn(routine, day)) continue;
        const { title, note, type, books, quantity, urgent, createdBy } = routine;
        try {
          await this.tasks.updateOne(
            { routine: routine._id, dueDate: day },
            { $setOnInsert: { title, note, type, books, quantity, urgent: !!urgent, steps: this.freshSteps(routine.steps), createdBy, assignee, status: 'todo' } },
            { upsert: true },
          );
        } catch (error) {
          if (error?.code !== 11000) throw error;
        }
      }
      await this.routines.updateOne({ _id: routine._id, lastDate: { $lt: today } }, { $set: { lastDate: today } });
    }
  }

  async actor(admin: any, as?: string): Promise<TaskActor> {
    const staff = await this.staff.resolveActor(admin);
    if (!staff) throw new UnauthorizedException('Please sign in again.');
    if (staff.role === OWNER_ROLE) {
      const person = OWNERS.find((owner) => owner.id === as);
      return {
        _id: person ? new Types.ObjectId(person.id) : staff._id,
        name: person ? person.name : staff.name,
        owner: true,
        seeAll: true,
      };
    }
    const allowed = await this.access.exists({ admin: staff._id, seeAll: true });
    return { _id: staff._id, name: staff.name, owner: false, seeAll: Boolean(allowed) };
  }

  /** Query part that keeps an employee to their own tasks. */
  visible(actor: TaskActor): Record<string, any> {
    return actor.seeAll ? {} : { 'assignee._id': actor._id };
  }

  private async people() {
    const admins: any[] = await this.admins
      .find({ hasAccess: { $ne: false }, role: { $ne: OWNER_ROLE } })
      .select('name username')
      .lean();
    const staff = admins
      .map((admin) => ({ id: String(admin._id), name: String(admin.name || admin.username || 'Staff'), owner: false }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [...OWNERS.map((owner) => ({ ...owner, owner: true })), ...staff];
  }

  private async withAccess(people: any[]) {
    const allowed: any[] = await this.access.find({ seeAll: true }).select('admin').lean();
    const ids = new Set(allowed.map((row) => String(row.admin)));
    return people.map((person) => ({ ...person, seeAll: person.owner || ids.has(person.id) }));
  }

  person(actor: any) {
    return { _id: actor._id, name: actor.name };
  }

  /** Tick or start: one's own tasks, and a free task one can see. */
  canWork(task: any, actor: TaskActor) {
    return this.canEdit(task, actor) || (actor.seeAll && !task.assignee);
  }

  canEdit(task: any, actor: TaskActor) {
    return actor.owner || (Boolean(task.assignee) && String(task.assignee._id) === String(actor._id));
  }

  /** A task this person may see; for anyone else it does not exist. */
  private async find(id: string, actor: TaskActor): Promise<any> {
    if (!/^[a-f\d]{24}$/i.test(String(id))) throw new BadRequestException('Unknown task.');
    const task = await this.tasks.findOne({ ...this.visible(actor), _id: id }).lean();
    if (!task) throw new NotFoundException('This task was not found. It may have been deleted.');
    return task;
  }

  private async routinesOf(tasks: any[]) {
    const ids = [...new Set(tasks.filter((task) => task.routine).map((task) => String(task.routine)))];
    const list: any[] = ids.length ? await this.routines.find({ _id: { $in: ids } }).lean() : [];
    return new Map<string, any>(list.map((routine) => [String(routine._id), routine]));
  }

  private async one(task: any, actor: TaskActor) {
    return { success: true, data: this.view(task, await this.routinesOf([task]), actor, dhakaToday()) };
  }

  private view(task: any, routines: Map<string, any>, actor: TaskActor, today: string) {
    const routine = task.routine && routines.get(String(task.routine));
    const person = (value: any) => (value ? { id: String(value._id), name: value.name } : null);
    return {
      id: String(task._id),
      title: task.title,
      note: task.note || '',
      type: task.type,
      books: (task.books || []).map((book) => ({ ...book, productId: String(book.productId) })),
      quantity: task.quantity || 1,
      link: task.link || '',
      urgent: !!task.urgent,
      steps: (task.steps || []).map((step) => ({ id: String(step._id), text: step.text, done: !!step.done })),
      version: this.versionOf(task),
      status: task.status,
      dueDate: task.dueDate,
      doneDate: task.doneDate || null,
      late: task.status !== 'done' && task.dueDate < today,
      repeat: routine?.active ? routine.repeat : '',
      assignee: person(task.assignee),
      createdBy: person(task.createdBy),
      doneBy: person(task.doneBy),
      canWork: this.canWork(task, actor),
      canEdit: this.canEdit(task, actor),
      canDelete: actor.owner,
    };
  }

  private async startRoutine(fields: any, repeat: string, dueDate: string) {
    return this.routines.create({
      ...fields, steps: this.freshSteps(fields.steps), repeat, anchorDate: dueDate, lastDate: this.copiedUntil(dueDate), active: true,
    });
  }

  /** A routine started on a past day begins again today; it does not fill the days between. */
  private copiedUntil(dueDate: string) {
    const yesterday = shiftDay(dhakaToday(), -1);
    return dueDate > yesterday ? dueDate : yesterday;
  }

  private versionOf(task: any) {
    return task.updatedAt ? new Date(task.updatedAt).toISOString() : '';
  }

  private freshSteps(steps: any[]) {
    return (steps || []).map((step) => ({ _id: step._id, text: step.text, done: false }));
  }

  /** Steps as the form sends them; one that was there before keeps its tick. */
  private stepsOf(value: any, current: any[]) {
    if (value === undefined || value === null) return current;
    if (!Array.isArray(value) || value.length > MAX_STEPS) throw new BadRequestException(`Add up to ${MAX_STEPS} steps.`);
    const before = new Map(current.map((step) => [String(step._id), step]));
    return value
      .map((step) => ({ id: String(step?.id || ''), text: typeof step?.text === 'string' ? step.text.trim() : '' }))
      .filter((step) => step.text)
      .map(({ id, text }) => {
        if (text.length > 200) throw new BadRequestException('Keep each step under 200 characters.');
        const old = before.get(id);
        before.delete(id);
        return { _id: old?._id || new Types.ObjectId(), text, done: !!old?.done };
      });
  }

  private repeatOf(body: any) {
    const repeat = body?.repeat || '';
    if (repeat && !REPEATS.includes(repeat)) throw new BadRequestException('Unknown repeat option.');
    return repeat;
  }

  private quantityOf(value: any) {
    const quantity = Number(value);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_VIDEOS)
      throw new BadRequestException(`Number of videos must be 1 to ${MAX_VIDEOS}.`);
    return quantity;
  }

  private linkOf(value: any) {
    const text = String(value || '').trim();
    if (!text) return '';
    let url: URL;
    try {
      url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : 'https://' + text);
    } catch (_error) {
      throw new BadRequestException('This link is not valid.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.href.length > 500)
      throw new BadRequestException('This link is not valid.');
    return url.href;
  }

  private async fields(body: any, actor: TaskActor, current?: any) {
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) throw new BadRequestException('Write what needs to be done.');
    if (title.length > 200) throw new BadRequestException('Keep the task under 200 characters.');
    const note = typeof body?.note === 'string' ? body.note.trim() : '';
    if (note.length > 2000) throw new BadRequestException('Keep the note under 2000 characters.');
    const type = body?.type || 'other';
    if (!TASK_TYPES.includes(type)) throw new BadRequestException('Unknown task type.');
    return {
      title,
      note,
      type,
      books: await this.booksOf(body?.bookIds, current?.books || []),
      quantity: type === 'video' ? this.quantityOf(body?.quantity ?? 1) : 1,
      // What comes first is the owners' decision.
      urgent: actor.owner && typeof body?.urgent === 'boolean' ? body.urgent : !!current?.urgent,
      steps: this.stepsOf(body?.steps, current?.steps || []),
      assignee: await this.assigneeOf(body?.assigneeId, actor, current?.assignee),
    };
  }

  async booksOf(value: any, current: any[]) {
    if (value === undefined || value === null) return current;
    if (!Array.isArray(value) || value.length > MAX_BOOKS || value.some((id) => !/^[a-f\d]{24}$/i.test(String(id))))
      throw new BadRequestException(`Choose up to ${MAX_BOOKS} books.`);
    const ids = [...new Set(value.map((id) => String(id).toLowerCase()))];
    if (!ids.length) return [];
    const [products, packages]: any[][] = await Promise.all([
      this.products.find({ _id: { $in: ids } }).select('name images').lean(),
      this.packages.find({ _id: { $in: ids } }).select('name image').lean(),
    ]);
    // Books deleted from the shop stay on the tasks that already have them.
    const found = new Map<string, any>(current.map((book) => [String(book.productId), book]));
    for (const book of [...packages.map((p) => this.book(p, 'package')), ...products.map((p) => this.book(p, 'product'))])
      found.set(book.productId, { ...book, productId: new Types.ObjectId(book.productId) });
    if (ids.some((id) => !found.has(id))) throw new BadRequestException('A chosen book no longer exists.');
    return ids.map((id) => found.get(id));
  }

  async assigneeOf(value: any, actor: TaskActor, current: any) {
    if (!actor.owner) return current;
    if (!value) return null;
    if (current && String(current._id) === String(value)) return current;
    const person = (await this.people()).find((staff) => staff.id === String(value));
    if (!person) throw new BadRequestException('Choose a staff member from the list.');
    return { _id: new Types.ObjectId(person.id), name: person.name };
  }

  private book(doc: any, kind: 'product' | 'package') {
    return {
      productId: String(doc._id),
      name: String(doc.name || 'Book'),
      kind,
      image: String((kind === 'package' ? doc.image : doc.images?.[0]) || ''),
    };
  }

  private async bookList() {
    if (this.books && Date.now() - this.books.at < BOOK_CACHE_MS) return this.books;
    const [products, packages]: any[][] = await Promise.all([
      this.products
        .find()
        .sort({ totalSold: -1, createdAt: -1 })
        .select('name nameEn seoKeywords translatorName category.name publisher.name author.name totalSold images')
        .lean(),
      this.packages.find().sort({ createdAt: -1 }).select('name image').lean(),
    ]);
    this.books = {
      at: Date.now(),
      list: [...products.map((p) => this.book(p, 'product')), ...packages.map((p) => this.book(p, 'package'))],
      search: prepareCandidates([...products, ...packages]),
    };
    return this.books;
  }
}
