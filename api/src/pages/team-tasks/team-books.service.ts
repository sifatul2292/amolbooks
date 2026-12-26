import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { dhakaToday, TaskActor, TeamTasksService } from './team-tasks.service';

const STAGES = ['next', 'doing', 'done'];
const MAX_DONE = 300;

/** The books the team works on: next, working on it now, done. */
@Injectable()
export class TeamBooksService {
  constructor(
    @InjectModel('TeamBook') private readonly books: Model<any>,
    @InjectModel('TeamTask') private readonly tasks: Model<any>,
    private readonly teamTasks: TeamTasksService,
  ) {}

  async list(admin: any, as?: string) {
    const actor = await this.teamTasks.actor(admin, as);
    const mine = this.teamTasks.visible(actor);
    const [open, done, doneTotal]: any[] = await Promise.all([
      this.books.find({ ...mine, status: { $ne: 'done' } }).sort({ createdAt: 1 }).lean(),
      this.books.find({ ...mine, status: 'done' }).sort({ doneAt: -1 }).limit(MAX_DONE).lean(),
      this.books.countDocuments({ ...mine, status: 'done' }),
    ]);
    const progress = await this.progress([...open, ...done], mine);
    const show = (book: any) => this.view(book, actor, progress(book));
    return {
      success: true,
      data: {
        today: dhakaToday(),
        next: open.filter((book) => book.status === 'next').map(show),
        doing: open.filter((book) => book.status === 'doing').map(show),
        done: done.map(show),
        doneTotal,
      },
    };
  }

  async create(body: any, admin: any, as?: string) {
    const actor = await this.teamTasks.actor(admin, as);
    if (!actor.owner) throw new ForbiddenException('Only an owner can add books.');
    const book = {
      ...(await this.bookOf(body)),
      note: this.noteOf(body?.note),
      assignee: await this.teamTasks.assigneeOf(body?.assigneeId, actor, null),
      createdBy: this.teamTasks.person(actor),
      ...this.stage(body?.status ?? 'next', null, actor),
    };
    await this.notTwice(book);
    const saved: any = await this.books.create(book);
    return { success: true, data: { id: String(saved._id) } };
  }

  /** Owners change everything; an employee the stage and note of their own books. */
  async update(id: string, body: any, admin: any, as?: string) {
    const actor = await this.teamTasks.actor(admin, as);
    const book = await this.find(id, actor);
    const own = this.teamTasks.canEdit(book, actor);
    const takes = !own && this.teamTasks.canWork(book, actor);
    if (!own && !takes) throw new ForbiddenException('This book is with someone else.');
    const set: any = {};
    if (actor.owner) {
      if (body?.bookId !== undefined || body?.title !== undefined) Object.assign(set, await this.bookOf(body, book));
      if (body?.assigneeId !== undefined)
        set.assignee = await this.teamTasks.assigneeOf(body.assigneeId, actor, book.assignee);
    }
    if (own && body?.note !== undefined) set.note = this.noteOf(body.note);
    if (body?.status !== undefined) {
      Object.assign(set, this.stage(body.status, book, actor));
      // Whoever starts a book nobody has becomes the one in charge.
      if (takes) set.assignee = this.teamTasks.person(actor);
    }
    await this.notTwice({ ...book, ...set });
    const saved = await this.books.findByIdAndUpdate(book._id, { $set: set }, { new: true, runValidators: true }).lean();
    if (!saved) throw new NotFoundException('This book was removed from the list.');
    return { success: true, data: { id: String(book._id) } };
  }

  /** Takes a book off the list; its tasks stay. */
  async remove(id: string, admin: any, as?: string) {
    const actor = await this.teamTasks.actor(admin, as);
    if (!actor.owner) throw new ForbiddenException('Only an owner can remove books.');
    const book = await this.find(id, actor);
    await this.books.deleteOne({ _id: book._id });
    return { success: true, data: { id: String(book._id) } };
  }

  /** Books finished between two Bangladesh days, for the monthly report. */
  async finished(from: string, to: string, mine: Record<string, any>) {
    const list: any[] = await this.books
      .find({ ...mine, status: 'done', doneDate: { $gte: from, $lte: to } })
      .sort({ doneAt: 1 })
      .lean();
    return list.map((book) => ({
      id: String(book._id), name: book.title, image: book.image || '',
      person: book.assignee?.name || '', doneDate: book.doneDate,
    }));
  }

  /**
   * Tasks and videos of each listed book. A book that was finished before and is
   * worked on again counts only what came after that earlier finish.
   */
  private async progress(list: any[], mine: Record<string, any>) {
    const ids = list.filter((book) => book.productId).map((book) => book.productId);
    const [tasks, finishes]: any[][] = ids.length
      ? await Promise.all([
          this.tasks
            .find({ ...mine, 'books.productId': { $in: ids } })
            .select('books.productId status type quantity dueDate doneDate routine')
            .lean(),
          this.books.find({ productId: { $in: ids }, status: 'done' }).select('productId doneDate doneAt').lean(),
        ])
      : [[], []];
    const today = dhakaToday();
    return (book: any) => {
      const id = String(book.productId || '');
      const same = id ? tasks.filter((task) => task.books.some((row) => String(row.productId) === id)) : [];
      const since = finishes
        .filter((row) => String(row.productId) === id && String(row._id) !== String(book._id) && (!book.doneAt || row.doneAt < book.doneAt))
        .reduce((latest, row) => (row.doneDate > latest ? row.doneDate : latest), '');
      const done = same.filter(
        (task) => task.status === 'done' && task.doneDate > since && (!book.doneDate || task.doneDate <= book.doneDate),
      );
      // Missed copies of a repeating task are not still to do.
      const open = book.status === 'done' ? [] : same.filter((task) => task.status !== 'done' && (!task.routine || task.dueDate >= today));
      return {
        tasksDone: done.length,
        tasks: done.length + open.length,
        videos: done.reduce((sum, task) => sum + (task.type === 'video' ? task.quantity || 1 : 0), 0),
      };
    };
  }

  private view(book: any, actor: TaskActor, progress: any) {
    return {
      id: String(book._id),
      productId: book.productId ? String(book.productId) : '',
      name: book.title,
      kind: book.kind,
      image: book.image || '',
      note: book.note || '',
      status: book.status,
      startedDate: book.startedDate || null,
      doneDate: book.doneDate || null,
      assignee: book.assignee ? { id: String(book.assignee._id), name: book.assignee.name } : null,
      ...progress,
      canWork: this.teamTasks.canWork(book, actor),
      canEdit: this.teamTasks.canEdit(book, actor),
    };
  }

  private async find(id: string, actor: TaskActor): Promise<any> {
    if (!/^[a-f\d]{24}$/i.test(String(id))) throw new BadRequestException('Unknown book.');
    const book = await this.books.findOne({ ...this.teamTasks.visible(actor), _id: id }).lean();
    if (!book) throw new NotFoundException('This book was not found. It may have been removed from the list.');
    return book;
  }

  private stage(status: any, current: any, actor: TaskActor) {
    if (!STAGES.includes(status)) throw new BadRequestException('Choose next, working on it or done.');
    if (current?.status === status) return {};
    const today = dhakaToday();
    return {
      status,
      startedDate: status === 'next' ? null : current?.startedDate || (status === 'doing' ? today : null),
      doneDate: status === 'done' ? today : null,
      doneAt: status === 'done' ? new Date() : null,
      doneBy: status === 'done' ? this.teamTasks.person(actor) : null,
    };
  }

  /** A book from the shop, or just a title for one that is not there yet. */
  private async bookOf(body: any, current?: any) {
    if (body?.bookId) {
      const had = current?.productId
        ? [{ productId: current.productId, name: current.title, kind: current.kind, image: current.image }]
        : [];
      const [book] = await this.teamTasks.booksOf([body.bookId], had);
      return { productId: new Types.ObjectId(String(book.productId)), title: book.name, kind: book.kind, image: book.image || '' };
    }
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) throw new BadRequestException('Choose a book or write its name.');
    if (title.length > 200) throw new BadRequestException('Keep the name under 200 characters.');
    return { productId: null, title, kind: 'product', image: '' };
  }

  private noteOf(value: any) {
    const note = typeof value === 'string' ? value.trim() : '';
    if (note.length > 2000) throw new BadRequestException('Keep the note under 2000 characters.');
    return note;
  }

  /** The same book can be done many times, but is open only once. */
  private async notTwice(book: any) {
    if (book.status === 'done') return;
    const same = book.productId ? { productId: book.productId } : { productId: null, title: book.title };
    if (await this.books.exists({ ...same, status: { $ne: 'done' }, ...(book._id ? { _id: { $ne: book._id } } : {}) }))
      throw new BadRequestException('This book is already on the list.');
  }
}
