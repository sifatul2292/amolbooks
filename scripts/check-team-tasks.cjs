// Isolated Mongo/Nest check for Team Tasks: throwaway local database, real guarded
// HTTP, no production data and no outside requests. Build api/ first.
// `--serve` fills in sample data and keeps http://localhost:3123 running to look at.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const lib = createRequire(path.join(root, 'api/package.json'));
lib('reflect-metadata');
const mongoose = lib('mongoose');
const jwt = lib('jsonwebtoken');
const { NestFactory } = lib('@nestjs/core');
const { Module, VersioningType } = lib('@nestjs/common');
const { MongooseModule } = lib('@nestjs/mongoose');
const { ConfigModule } = lib('@nestjs/config');
const { PassportModule } = lib('@nestjs/passport');
const dist = (file) => require('../api/dist/' + file);
const { TeamTasksModule } = dist('pages/team-tasks/team-tasks.module');
const { TeamTasksService, OWNERS, repeatsOn, shiftDay, dhakaToday } = dist('pages/team-tasks/team-tasks.service');
const { JwtAdminStrategy } = dist('pages/admin/jwt-admin.strategy');
const { customerManagerPages } = dist('pages/customer-manager/customer-manager-pages');

const serve = process.argv.includes('--serve');
const name = 'amol_team_tasks_test_' + crypto.randomBytes(6).toString('hex');
const uri = 'mongodb://127.0.0.1:27017/' + name;
const secret = 'isolated-team-tasks-fixture-secret';
let app, connection;

(async () => {
  const html = fs.readFileSync(path.join(root, 'gtm-snippets/team-tasks.html'), 'utf8');
  new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1], { filename: 'team-tasks.html' });

  class FixtureModule {}
  Module({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => ({ adminJwtSecret: secret })] }),
      MongooseModule.forRoot(uri, { serverSelectionTimeoutMS: 3000 }),
      PassportModule,
      TeamTasksModule,
    ],
    providers: [JwtAdminStrategy],
  })(FixtureModule);
  app = await NestFactory.create(FixtureModule, { logger: ['error'] });
  app.enableVersioning({ type: VersioningType.URI });
  app.setGlobalPrefix('api');
  app.use(customerManagerPages(root));
  await app.listen(serve ? 3123 : 0, '127.0.0.1');
  const base = 'http://127.0.0.1:' + app.getHttpServer().address().port;
  connection = await mongoose.createConnection(uri).asPromise();
  const db = connection.db;
  const service = app.get(TeamTasksService);
  await service.tasks.init();
  await service.routines.init();

  const id = () => new mongoose.Types.ObjectId();
  const staff = async (fullName, username, role, extra = {}) => {
    const doc = { _id: id(), name: fullName, username, role, hasAccess: true, readOnly: false, ...extra };
    await db.collection('admins').insertOne(doc);
    return { _id: String(doc._id), username, role, permissions: [] };
  };
  const owner = await staff('Owner Hasan', 'owner', 'super_admin');
  const rahim = await staff('Rahim Sales', 'rahim', 'salesman');
  const sumi = await staff('Sumi Editor', 'sumi', 'editor');
  const karim = await staff('Karim Admin', 'karim', 'admin');
  const old = await staff('Old Staff', 'old', 'salesman', { hasAccess: false });
  const token = ({ as, sendAs, ...who }) => jwt.sign(who, secret, { expiresIn: '12h' });
  // `owner` is Sifat on the shared Super Admin account; `ridom` is the other person on it.
  const [sifat, ridomPerson] = OWNERS;
  const ridom = { ...owner, as: ridomPerson.id };
  const call = async (method, url, who, body) => {
    const as = who && (who.as || (who === owner ? sifat.id : who.sendAs));
    const response = await fetch(base + '/api/team-tasks' + url + (as ? (url.includes('?') ? '&' : '?') + 'as=' + as : ''), {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { administrator: token(who) } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    return { status: response.status, data: payload.data, message: payload.message };
  };
  const ok = async (...args) => {
    const result = await call(...args);
    assert.equal(result.status, 200, JSON.stringify([args[0], args[1], result.message]));
    return result.data;
  };

  const today = dhakaToday();
  const books = ['প্রোডাক্টিভ মুসলিম', 'The Story of Mohammad (SA.)', 'নামাজ হৃদয়ের প্রশান্তি', 'ইসলামি অর্থনীতি ও উদ্যোক্তা', 'দুআ বিশ্বকোষ', '<img src=x onerror=alert(1)>']
    .map((title, i) => ({ _id: id(), name: title, slug: 'book-' + i, totalSold: 100 - i, images: [] }));
  const pack = { _id: id(), name: 'Productive Muslim package', slug: 'pack', image: '' };
  await db.collection('products').insertMany(books);
  await db.collection('specialpackages').insertOne(pack);
  const [bookA, bookB, bookC] = books.map((book) => String(book._id));
  const at = (day, time = '12:00') => new Date(day + 'T' + time + ':00+06:00');
  const line = (book, quantity, salePrice, extra = {}) => ({ _id: book._id, name: book.name, quantity, salePrice, ...extra });
  let orderNumber = 1000;
  const order = (createdAt, orderedItems, extra = {}) => {
    const total = orderedItems.reduce((sum, item) => sum + item.quantity * item.salePrice, 0);
    return { _id: id(), orderId: String(++orderNumber), createdAt, orderedItems, grandTotal: total + 60, deliveryCharge: 60, orderStatus: 1, ...extra };
  };

  if (serve) return sample();

  // 1. Repeat rules. 2026-12-25 is a Friday.
  assert.equal(repeatsOn({ repeat: 'daily', anchorDate: '2026-12-01' }, '2026-12-25'), true);
  assert.equal(repeatsOn({ repeat: 'workdays', anchorDate: '2026-12-01' }, '2026-12-25'), false);
  assert.equal(repeatsOn({ repeat: 'workdays', anchorDate: '2026-12-01' }, '2026-12-26'), true);
  assert.equal(repeatsOn({ repeat: 'weekly', anchorDate: '2026-12-18' }, '2026-12-25'), true);
  assert.equal(repeatsOn({ repeat: 'weekly', anchorDate: '2026-12-18' }, '2026-12-24'), false);
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31');

  // 2. Login, roles and bad input.
  assert.equal((await call('GET', '', null)).status, 401);
  assert.equal((await call('POST', '', null, { title: 'x' })).status, 401);
  assert.equal((await call('GET', '/month', null)).status, 401);
  for (const body of [{}, { title: ' ' }, { title: 'x', type: 'nope' }, { title: 'x', dueDate: '2026-02-30' }, { title: 'x', repeat: 'hourly' },
    { title: 'x', type: 'video', quantity: 0 }, { title: 'x', bookIds: ['bad'] }, { title: 'x', bookIds: [String(id())] }, { title: 'x', assigneeId: old._id },
    { title: 'x', assigneeId: { $ne: null } }, { title: 'x'.repeat(201) }])
    assert.equal((await call('POST', '', owner, body)).status, 400, JSON.stringify(body).slice(0, 80));
  assert.equal((await call('GET', '?date=2026-13-01', owner)).status, 400);
  assert.equal((await call('GET', '/month?month=2999-01', owner)).status, 400);
  assert.equal((await call('PUT', '/nope/status', owner, { status: 'done' })).status, 400);
  assert.equal((await call('PUT', '/' + id() + '/status', owner, { status: 'done' })).status, 404);

  // 3. Assigning, and what staff may touch.
  const forRahim = await ok('POST', '', owner, { title: 'Call customers', type: 'orders', assigneeId: rahim._id });
  assert.equal(forRahim.assignee.name, 'Rahim Sales');
  assert.equal(forRahim.dueDate, today);
  // Two owners on one account.
  assert.deepEqual(OWNERS.map((person) => person.name), ['Sifat', 'Ridom']);
  const forRidom = await ok('POST', '', owner, { title: 'For Ridom', assigneeId: ridomPerson.id });
  assert.deepEqual([forRidom.assignee.name, forRidom.createdBy.name], ['Ridom', 'Sifat']);
  assert.equal((await ok('PUT', '/' + forRidom.id + '/status', ridom, { status: 'done' })).doneBy.name, 'Ridom');
  let list = await ok('GET', '', ridom);
  assert.deepEqual([list.me.name, list.me.owner, list.tasks.length], ['Ridom', true, 2], 'An owner sees every task');
  assert.deepEqual(list.people.map((person) => person.name), ['Sifat', 'Ridom', 'Karim Admin', 'Rahim Sales', 'Sumi Editor'], 'The shared account itself is not a person');
  assert.equal((await ok('GET', '', { ...owner, as: String(id()) })).me.name, 'Owner Hasan', 'An unknown owner id is not trusted');
  // Employees: own tasks only, no adding, deleting or assigning; also for the Admin role.
  for (const who of [rahim, sumi, karim, { ...rahim, sendAs: sifat.id }]) {
    assert.equal((await call('POST', '', who, { title: 'My own task' })).status, 403);
    assert.equal((await call('PUT', '/access/' + rahim._id, who, { seeAll: true })).status, 401);
    assert.equal((await ok('GET', '', who)).me.owner, false);
  }
  list = await ok('GET', '', rahim);
  assert.deepEqual(list.tasks.map((task) => task.title), ['Call customers']);
  assert.deepEqual(list.people.map((person) => person.name), ['Rahim Sales']);
  assert.equal('seeAll' in list.people[0], false);
  assert.equal((await ok('GET', '', karim)).tasks.length, 0);
  for (const [method, url, body] of [['PUT', '/status', { status: 'done' }], ['PUT', '', { title: 'Changed' }]])
    assert.equal((await call(method, '/' + forRahim.id + url, sumi, body)).status, 404, 'Someone else’s task does not exist for an employee');
  assert.equal((await call('DELETE', '/' + forRahim.id, rahim)).status, 403);
  let own = await ok('PUT', '/' + forRahim.id, rahim, { title: 'Call customers, edited', type: 'orders', assigneeId: sumi._id, repeat: 'daily' });
  assert.deepEqual([own.title, own.assignee.name, own.repeat, own.canDelete], ['Call customers, edited', 'Rahim Sales', '', false]);
  // The owners' switch.
  const nobody = await ok('POST', '', owner, { title: 'Who can do this?', assigneeId: '' });
  assert.equal(nobody.assignee, null);
  assert.equal((await call('PUT', '/' + nobody.id + '/status', sumi, { status: 'doing' })).status, 404, 'Free tasks are for the owners to hand out');
  assert.equal((await call('PUT', '/access/' + sumi._id, owner, { seeAll: 'yes' })).status, 400);
  assert.equal((await call('PUT', '/access/' + sifat.id, owner, { seeAll: false })).status, 400);
  await ok('PUT', '/access/' + sumi._id, owner, { seeAll: true });
  assert.equal((await ok('GET', '', owner)).people.find((person) => person.name === 'Sumi Editor').seeAll, true);
  list = await ok('GET', '', sumi);
  assert.equal(list.tasks.length, 3, 'An allowed employee sees everyone’s tasks');
  assert.deepEqual([list.tasks[0].canWork, list.tasks[0].canEdit], [false, false]);
  assert.equal((await call('PUT', '/' + forRahim.id + '/status', sumi, { status: 'done' })).status, 403, 'but changes only their own');
  assert.equal((await call('PUT', '/' + forRahim.id, sumi, { title: 'x' })).status, 403);
  assert.equal((await ok('PUT', '/' + nobody.id + '/status', sumi, { status: 'doing' })).assignee.name, 'Sumi Editor', 'Starting a free task takes it');
  await ok('PUT', '/access/' + sumi._id, owner, { seeAll: false });
  assert.deepEqual((await ok('GET', '', sumi)).tasks.map((task) => task.title), ['Who can do this?']);
  assert.equal(list.people.some((person) => person.name === 'Old Staff'), false);

  // 4. Done, undone, links.
  let done = await ok('PUT', '/' + forRahim.id + '/status', rahim, { status: 'done' });
  assert.equal(done.doneDate, today);
  done = await ok('PUT', '/' + forRahim.id + '/status', rahim, { status: 'todo' });
  assert.equal(done.doneDate, null);
  const video = await ok('POST', '', owner, { title: 'Reels', type: 'video', quantity: 3, bookIds: [bookA, bookB, bookA], assigneeId: sumi._id });
  assert.equal(video.books.length, 2, 'The same book counts once');
  assert.equal((await call('PUT', '/' + video.id + '/status', sumi, { status: 'done', link: 'javascript:alert(1)' })).status, 400);
  done = await ok('PUT', '/' + video.id + '/status', sumi, { status: 'done', quantity: 2, link: 'facebook.com/reel/1' });
  assert.equal(done.link, 'https://facebook.com/reel/1');
  assert.equal(done.quantity, 2);

  // 5. Unfinished tasks carry over; finished and future ones do not.
  const late = await ok('POST', '', owner, { title: 'Late one', dueDate: shiftDay(today, -3) });
  await ok('POST', '', owner, { title: 'Next week', dueDate: shiftDay(today, 5) });
  list = await ok('GET', '', owner);
  assert.equal(list.tasks.find((task) => task.id === late.id).late, true);
  assert.deepEqual(list.upcoming.map((task) => task.title), ['Next week']);
  assert.equal(list.tasks.some((task) => task.title === 'Next week'), false);
  await ok('PUT', '/' + late.id + '/status', owner, { status: 'done' });
  assert.equal((await ok('GET', '?date=' + shiftDay(today, -3), owner)).tasks[0].status, 'done');
  assert.equal((await ok('GET', '', owner)).tasks.filter((task) => task.id === late.id).length, 1, 'Shown on the day it was done');

  // 6. Repeating tasks: one copy a day, no pile-up, edit and stop.
  const routineTask = await ok('POST', '', owner, { title: 'Check stock', type: 'stock', repeat: 'daily', assigneeId: rahim._id });
  assert.equal(routineTask.repeat, 'daily');
  await service.routines.updateOne({ title: 'Check stock' }, { $set: { lastDate: shiftDay(today, -5) } });
  await service.tasks.updateOne({ _id: routineTask.id }, { $set: { dueDate: shiftDay(today, -5) } });
  await Promise.all(Array.from({ length: 6 }, () => ok('GET', '', owner)));
  const copies = await service.tasks.find({ title: 'Check stock' }).sort({ dueDate: 1 }).lean();
  assert.deepEqual(copies.map((copy) => copy.dueDate), [5, 4, 3, 2, 1, 0].map((back) => shiftDay(today, -back)), 'One copy per day when six people open the page');
  list = await ok('GET', '', owner);
  let shown = list.tasks.filter((task) => task.title === 'Check stock');
  assert.equal(shown.length, 1, 'Missed days do not pile up');
  assert.equal(shown[0].dueDate, today);
  await ok('PUT', '/' + shown[0].id, owner, { title: 'Check stock and prices', type: 'stock', repeat: 'daily', assigneeId: sumi._id, applyNext: false });
  let routine = await service.routines.findOne({}).lean();
  assert.equal(routine.title, 'Check stock', 'Only this day changed');
  await ok('PUT', '/' + shown[0].id, owner, { title: 'Check stock and prices', type: 'stock', repeat: 'workdays', assigneeId: sumi._id });
  routine = await service.routines.findOne({}).lean();
  assert.deepEqual([routine.title, routine.repeat, routine.assignee.name], ['Check stock and prices', 'workdays', 'Sumi Editor']);
  own = await ok('PUT', '/' + shown[0].id, sumi, { title: 'Only today', type: 'stock', repeat: '', applyNext: true });
  assert.deepEqual([own.title, own.repeat], ['Only today', 'workdays']);
  assert.equal((await service.routines.findOne({}).lean()).title, 'Check stock and prices', 'An employee’s edit stays on that day');
  await ok('DELETE', '/' + shown[0].id, owner);
  await ok('GET', '', owner);
  assert.equal(await service.tasks.countDocuments({ dueDate: today, routine: routine._id }), 0, 'A deleted copy stays deleted');
  // A staff member who left: the next copy is free for someone else.
  await service.routines.updateOne({ _id: routine._id }, { $set: { repeat: 'daily', lastDate: shiftDay(today, -1), 'assignee._id': new mongoose.Types.ObjectId(old._id) } });
  await ok('GET', '', owner);
  const copy = await service.tasks.findOne({ dueDate: today, routine: routine._id }).lean();
  assert.equal(copy.assignee, null);
  await ok('DELETE', '/' + copy._id + '?stop=1', owner);
  await service.routines.updateOne({ _id: routine._id }, { $set: { lastDate: shiftDay(today, -1) } });
  await ok('GET', '', owner);
  assert.equal(await service.tasks.countDocuments({ dueDate: today, routine: routine._id }), 0, 'A stopped task does not come back');
  const weekly = await ok('POST', '', owner, { title: 'Weekly', repeat: 'weekly' });
  assert.equal((await ok('PUT', '/' + weekly.id, owner, { title: 'Weekly', repeat: '' })).repeat, '');
  assert.equal((await ok('PUT', '/' + weekly.id, owner, { title: 'Weekly', repeat: 'daily' })).repeat, 'daily');

  // 7. Book picker: best sellers first, Banglish, packages.
  assert.equal((await ok('GET', '/books', rahim))[0].productId, bookA);
  assert.ok((await ok('GET', '/books?q=namaj', rahim)).some((book) => book.productId === bookC));
  assert.ok((await ok('GET', '/books?q=package', rahim)).some((book) => book.kind === 'package'));

  // 8. Books being worked on: next, now, done.
  await db.collection('teamtasks').deleteMany({});
  const shelf = async (who) => {
    const all = await ok('GET', '/working-books', who);
    return { ...all, names: ['next', 'doing', 'done'].map((stage) => all[stage].map((book) => book.name)) };
  };
  assert.equal((await call('GET', '/working-books', null)).status, 401);
  for (const body of [{}, { title: ' ' }, { bookId: 'bad' }, { bookId: String(id()) }, { bookId: bookA, status: 'nope' }, { bookId: bookA, assigneeId: old._id }, { title: 'x'.repeat(201) }])
    assert.equal((await call('POST', '/working-books', owner, body)).status, 400, JSON.stringify(body).slice(0, 80));
  const work = await ok('POST', '/working-books', owner, { bookId: bookA, status: 'doing', assigneeId: sumi._id, note: 'Reels and a new cover' });
  const fresh = await ok('POST', '/working-books', owner, { title: 'New book, not in the shop', assigneeId: '' });
  assert.equal((await call('POST', '/working-books', owner, { bookId: bookA })).status, 400, 'The same book is open only once');
  const both = { type: 'video', quantity: 2, bookIds: [bookA], assigneeId: sumi._id };
  const firstVideo = await ok('POST', '', owner, { title: 'Reels 1', ...both });
  await ok('POST', '', owner, { title: 'Reels 2', ...both });
  await ok('POST', '', owner, { title: 'Another book', bookIds: [bookB] });
  await ok('PUT', '/' + firstVideo.id + '/status', sumi, { status: 'done' });
  let shelves = await shelf(ridom);
  assert.deepEqual(shelves.names, [['New book, not in the shop'], [books[0].name], []]);
  let [working] = shelves.doing;
  assert.deepEqual([working.assignee.name, working.startedDate, working.tasksDone, working.tasks, working.videos, working.note], ['Sumi Editor', today, 1, 2, 2, 'Reels and a new cover']);
  // Employees: their own books only; stage and note, nothing else.
  assert.deepEqual((await shelf(rahim)).names, [[], [], []]);
  assert.equal((await call('PUT', '/working-books/' + fresh.id, sumi, { status: 'doing' })).status, 404);
  assert.equal((await call('POST', '/working-books', sumi, { title: 'Mine' })).status, 403);
  assert.equal((await call('DELETE', '/working-books/' + work.id, sumi)).status, 403);
  await ok('PUT', '/working-books/' + work.id, sumi, { status: 'done', note: 'Finished', title: 'Renamed', assigneeId: rahim._id });
  shelves = await shelf(sumi);
  assert.deepEqual(shelves.names, [[], [], [books[0].name]]);
  assert.deepEqual([shelves.done[0].doneDate, shelves.done[0].note, shelves.done[0].assignee.name, shelves.done[0].tasksDone, shelves.done[0].tasks], [today, 'Finished', 'Sumi Editor', 1, 1]);
  assert.deepEqual((await ok('GET', '/month', sumi)).booksDone.map((book) => [book.name, book.person]), [[books[0].name, 'Sumi Editor']]);
  assert.equal((await ok('GET', '/month', rahim)).booksDone.length, 0);
  // Allowed to see everyone's: look, take a free book, but not touch someone else's.
  await ok('PUT', '/access/' + rahim._id, owner, { seeAll: true });
  assert.deepEqual((await shelf(rahim)).names, [['New book, not in the shop'], [], [books[0].name]]);
  assert.equal((await call('PUT', '/working-books/' + work.id, rahim, { status: 'doing' })).status, 403);
  await ok('PUT', '/working-books/' + fresh.id, rahim, { status: 'doing' });
  assert.equal((await shelf(owner)).doing[0].assignee.name, 'Rahim Sales');
  await ok('PUT', '/access/' + rahim._id, owner, { seeAll: false });
  // Worked on again later: counts start after the earlier finish.
  const yesterday = shiftDay(today, -1);
  await db.collection('teambooks').updateOne({ title: books[0].name }, { $set: { doneDate: yesterday, doneAt: at(yesterday) } });
  await db.collection('teamtasks').updateOne({ title: 'Reels 1' }, { $set: { doneDate: yesterday } });
  await ok('POST', '/working-books', owner, { bookId: bookA, status: 'doing' });
  shelves = await shelf(owner);
  working = shelves.doing.find((book) => book.productId === bookA);
  assert.deepEqual([working.tasksDone, working.tasks, shelves.done[0].tasksDone], [0, 1, 1]);
  assert.equal((await call('PUT', '/working-books/' + work.id, owner, { status: 'next' })).status, 400, 'Reopening would list it twice');
  // The new book arrives in the shop: link it, then take it off the list; tasks stay.
  await ok('PUT', '/working-books/' + fresh.id, owner, { bookId: bookB, status: 'next' });
  const [linked] = (await shelf(owner)).next;
  assert.deepEqual([linked.name, linked.tasks, linked.startedDate], [books[1].name, 1, null]);
  await ok('DELETE', '/working-books/' + fresh.id, owner);
  assert.equal((await shelf(owner)).next.length, 0);
  assert.equal(await service.tasks.countDocuments({ title: 'Another book' }), 1);

  // 9. Monthly report on fixed past months.
  await Promise.all(['teamtasks', 'teamroutines', 'orders'].map((collection) => db.collection(collection).deleteMany({})));
  const person = { _id: new mongoose.Types.ObjectId(sumi._id), name: 'Sumi Editor' };
  const picked = (book) => ({ productId: book._id, name: book.name, kind: 'product', image: '' });
  const task = (extra) => ({ title: 'T', type: 'other', books: [], quantity: 1, assignee: person, status: 'todo', dueDate: '2026-10-05', routine: null, ...extra });
  const finished = (day, extra) => task({ status: 'done', dueDate: day, doneDate: day, doneAt: at(day), ...extra });
  await db.collection('teamtasks').insertMany([
    finished('2026-10-01', { type: 'video', quantity: 3, books: [picked(books[0]), picked(books[1])] }),
    finished('2026-10-31', { type: 'video', books: [picked(books[0])] }),
    finished('2026-10-10', { type: 'video', quantity: 2 }),
    finished('2026-10-12'),
    task({ dueDate: '2026-09-30', status: 'done', doneDate: '2026-10-02', doneAt: at('2026-10-02') }),
    task({ dueDate: '2026-10-20' }),
    task({ dueDate: '2026-10-21', type: 'video', quantity: 4, books: [picked(books[2])], assignee: null }),
    task({ dueDate: '2026-10-22', type: 'video', quantity: 9, books: [picked(books[2])], routine: id() }),
    finished('2026-11-01'),
  ]);
  await db.collection('orders').insertMany([
    order(at('2026-10-01', '00:00'), [line(books[0], 2, 100), line(books[1], 1, 200)], { grandTotal: 360, refundAmount: 100 }), // 200 for 400 of books
    order(at('2026-10-31', '23:59'), [line(books[0], 1, 100), line(books[0], 1, 100), line(books[2], 5, 0, { isGift: true })]),
    order(at('2026-10-15'), [line(pack, 1, 500)]),
    order(at('2026-10-15'), [line(books[0], 50, 100)], { orderStatus: 6 }),
    order(at('2026-10-15'), [line(books[0], 50, 100)], { courierStatus: { status: 'Returned' } }),
    order(at('2026-11-01', '00:00'), [line(books[0], 7, 100)]),
    order(at('2026-09-30', '23:00'), [line(books[0], 6, 100)]),
  ]);
  const spend = (day, complete = true) => ({ date: day, source: 'api', currency: 'BDT', spend: complete ? 10 : 11, breakdown: [{ campaignId: '77', campaignName: 'Ad', spend: 10 }] });
  await db.collection('metaadspends').insertMany(Array.from({ length: 31 }, (_, i) => spend('2026-10-' + String(i + 1).padStart(2, '0'))));
  await db.collection('campaignproducts').insertOne({ campaignId: '77', productId: books[0]._id, productName: books[0].name, kind: 'product' });
  let report = await ok('GET', '/month?month=2026-10', owner);
  assert.deepEqual(report.summary, { done: 5, planned: 7, plannedDone: 4, late: 3, videos: 6, videoBooks: 2, videosWithoutBook: 2 });
  assert.equal(report.daily.length, 31);
  assert.equal(report.daily.reduce((sum, day) => sum + day.done, 0), 5);
  const row = (wanted) => report.books.find((book) => book.productId === wanted);
  assert.deepEqual([row(bookA).videos, row(bookB).videos, row(bookC).videosPlanned], [4, 3, 4], 'A video about two books counts for each; missed repeating copies are not still to make');
  assert.deepEqual([row(bookA).copies, row(bookA).orders, row(bookA).sales, row(bookA).previousCopies], [4, 2, 300, 6], 'Bangladesh days, discounts and refunds shared, cancelled and returned left out');
  assert.equal(row(bookC).copies, 0, 'Gifts are not sales');
  assert.equal(row(String(pack._id)).copies, 1);
  assert.equal(row(bookA).adSpend, 310);
  assert.equal(row(bookA).roas, 0.97);
  assert.equal(report.sales.previousFrom, '2026-09-01');
  assert.equal(report.sales.previousTo, '2026-09-30');
  assert.deepEqual(report.people.map((entry) => [entry.name, entry.done, entry.videos, entry.late]), [['Sumi Editor', 5, 6, 2], ['Not assigned', 0, 0, 1]]);
  report = await ok('GET', '/month?month=2026-10', rahim);
  assert.deepEqual([report.summary.done, report.summary.planned, report.done.length, report.books.length], [0, 0, 0, 0], 'An employee’s month is their own');
  report = await ok('GET', '/month?month=2026-10', sumi);
  assert.deepEqual([report.summary.done, report.people.length], [5, 1]);
  await ok('PUT', '/access/' + rahim._id, owner, { seeAll: true });
  report = await ok('GET', '/month?month=2026-10', rahim);
  assert.equal(report.summary.done, 5);
  assert.equal(report.sales, null);
  assert.equal(JSON.stringify(report).includes('adSpend') || report.books.some((book) => 'sales' in book), false, 'Sales and ad money are for owners only');
  report = await ok('GET', '/month', owner);
  assert.equal(report.month, today.slice(0, 7));
  assert.equal(report.to, today);

  // 10. The page and its menu link.
  const page = await (await fetch(base + '/upload/static/team-tasks.html')).text();
  assert.match(page, /<title>Team Tasks · Amolbooks<\/title>/);
  assert.match(page, /class="ab-sb-item active" id="navTeamTasks" aria-current="page"/);
  assert.equal(page.split('class="ab-sb"').length, 2);
  console.log('Team Tasks: login, Sifat and Ridom on one account, employees limited to their own tasks, the see-everyone switch, done/undone, links, late and coming tasks, repeating tasks (one copy a day, no pile-up, edit, stop), book search, books being worked on (next, now, done, progress, who may see and change them), monthly report (videos per book, sales, ads, month edges), money hidden from employees and the menu link pass');

  // Sample month for looking at the page. Not production data.
  async function sample() {
    const people = [{ _id: sifat.id }, rahim, sumi, await staff('Munna Video', 'munna', 'editor')].map((who, i) => ({ _id: new mongoose.Types.ObjectId(who._id), name: ['Sifat', 'Rahim Sales', 'Sumi Editor', 'Munna Video'][i] }));
    const chosen = (i) => ({ productId: books[i]._id, name: books[i].name, kind: 'product', image: '' });
    const first = today.slice(0, 8) + '01';
    const jobs = [['Call back incomplete orders', 'orders', 1], ['Pack and book parcels', 'orders', 1], ['Facebook post design', 'post', 2], ['Check low stock and order from publishers', 'stock', 1], ['Review Meta campaign budget', 'ads', 0], ['ভিডিও এডিট: বইয়ের পাতা দেখানো', 'video', 3]];
    const rows = [];
    let n = 0;
    for (let day = first; day < today; day = shiftDay(day, 1)) {
      jobs.forEach(([title, type, who], j) => {
        n = (n * 31 + 17 + j) % 97;
        if (n % 5 === 0) return;
        const isDone = n % 11 !== 0;
        rows.push({ title, note: '', type, books: type === 'video' ? [chosen([0, 1, 0, 2][n % 4])] : [], quantity: type === 'video' ? 1 + (n % 2) : 1, assignee: people[who], createdBy: people[0], status: isDone ? 'done' : 'todo', dueDate: day, doneDate: isDone ? day : null, doneAt: isDone ? at(day) : null, doneBy: isDone ? people[who] : null, link: type === 'video' && isDone ? 'https://example.com/video' : '', routine: j < 5 ? id() : null, createdAt: at(day), updatedAt: at(day) });
      });
    }
    // Only a few old video tasks stay open as late ones.
    await db.collection('teamtasks').insertMany(rows.filter((r, i) => r.status === 'done' || i % 3 === 0).map((r) => (r.status === 'done' ? { ...r, routine: null } : r)));
    await db.collection('teamtasks').updateMany({ status: 'todo' }, { $set: { routine: null } });
    const add = (who, body) => ok('POST', '', who, body);
    await add(owner, { title: 'Call back incomplete orders', type: 'orders', repeat: 'workdays', assigneeId: rahim._id });
    await add(owner, { title: 'Check low stock and order from publishers', type: 'stock', repeat: 'daily', assigneeId: rahim._id, note: 'Look at the Buy list first.\nCall Somokalin before 3 pm.' });
    await add(owner, { title: 'প্রোডাক্টিভ মুসলিম বইয়ের ৩টি রিলস বানানো', type: 'video', quantity: 3, bookIds: [bookA, bookB], assigneeId: String(people[3]._id) });
    await add(owner, { title: 'Friday offer poster', type: 'post', assigneeId: sumi._id });
    await add(owner, { title: 'Reply to page messages', type: 'orders', assigneeId: ridomPerson.id });
    await add(owner, { title: 'Plan January campaign', type: 'ads', assigneeId: sifat.id, dueDate: shiftDay(today, 2) });
    const list = await ok('GET', '', owner);
    await ok('PUT', '/' + list.tasks.find((t) => t.title === 'Friday offer poster').id + '/status', owner, { status: 'doing' });
    await ok('PUT', '/' + list.tasks.find((t) => t.title.startsWith('Call back') && !t.late).id + '/status', rahim, { status: 'done' });
    const work = (body) => ok('POST', '/working-books', owner, body);
    await work({ bookId: bookA, status: 'doing', assigneeId: String(people[3]._id), note: '৩টি রিলস, তারপর নতুন পোস্টার' });
    await work({ bookId: bookC, status: 'doing', assigneeId: sumi._id });
    await work({ bookId: String(books[3]._id), assigneeId: rahim._id, note: 'Order 50 copies first' });
    await work({ title: 'নতুন বই: সফল উদ্যোক্তার গল্প', assigneeId: ridomPerson.id, note: 'Cover design, then printing' });
    await work({ bookId: bookB, status: 'done', assigneeId: sumi._id });
    await work({ bookId: String(books[4]._id), status: 'done', assigneeId: sifat.id });
    await add(owner, { title: 'নামাজ বইয়ের পোস্টার', type: 'post', bookIds: [bookC], assigneeId: sumi._id });
    const sales = [];
    const before = shiftDay(first, -1).slice(0, 8) + '01';
    for (let day = before, i = 0; day <= today; day = shiftDay(day, 1), i++)
      books.slice(0, 5).forEach((book, j) => {
        const quantity = Math.max(0, ((i * 7 + j * 5) % 6) - (j === 2 && day >= first ? 4 : j === 0 && day < first ? 2 : 0));
        if (quantity) sales.push(order(at(day), [line(book, quantity, 250 + j * 60)]));
      });
    await db.collection('orders').insertMany(sales);
    const spends = [];
    for (let day = first; day < today; day = shiftDay(day, 1))
      spends.push({ date: day, source: 'api', currency: 'BDT', spend: 500, breakdown: [{ campaignId: '1', campaignName: 'A', spend: 300 }, { campaignId: '2', campaignName: 'B', spend: 200 }] });
    if (spends.length) await db.collection('metaadspends').insertMany(spends);
    await db.collection('campaignproducts').insertMany([
      { campaignId: '1', productId: books[0]._id, productName: books[0].name, kind: 'product' },
      { campaignId: '2', productId: books[1]._id, productName: books[1].name, kind: 'product', products: [1, 3].map((i) => ({ productId: books[i]._id, productName: books[i].name, kind: 'product' })) },
    ]);
    fs.writeFileSync(path.join(require('node:os').tmpdir(), 'team-tasks-tokens.json'), JSON.stringify({ owner: token(owner), rahim: token(rahim), sifat: sifat.id }));
    console.log('Sample Team Tasks page: http://localhost:3123/upload/static/team-tasks.html');
    await new Promise((resolve) => ['SIGINT', 'SIGTERM'].forEach((signal) => process.once(signal, resolve)));
  }
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (connection) {
      await connection.dropDatabase();
      await connection.close();
    }
    if (app) await app.close();
  });
