import { Schema } from 'mongoose';

const PersonSchema = new Schema(
  { _id: { type: Schema.Types.ObjectId, required: true }, name: { type: String, required: true } },
  { _id: false },
);

const BookSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    kind: { type: String, enum: ['product', 'package'], default: 'product' },
    image: { type: String, default: '' },
  },
  { _id: false },
);

const StepSchema = new Schema({ text: { type: String, required: true, maxlength: 200 }, done: { type: Boolean, default: false } });

// What a task says; a repeating task's routine carries the same fields.
const details = () => ({
  title: { type: String, required: true, maxlength: 200 },
  note: { type: String, maxlength: 2000, default: '' },
  type: { type: String, required: true },
  books: { type: [BookSchema], default: [] },
  // Marketing videos: how many this task makes (counted once the task is done).
  quantity: { type: Number, default: 1 },
  // Urgent tasks come first in the list.
  urgent: { type: Boolean, default: false },
  // Small steps to tick on the way; a repeating task starts each day with none ticked.
  steps: { type: [StepSchema], default: [] },
  assignee: { type: PersonSchema, default: null },
  createdBy: { type: PersonSchema, default: null },
});

export const TeamTaskSchema = new Schema(
  {
    ...details(),
    status: { type: String, enum: ['todo', 'doing', 'done'], default: 'todo' },
    // Bangladesh calendar days, YYYY-MM-DD.
    dueDate: { type: String, required: true },
    doneDate: { type: String, default: null },
    doneAt: { type: Date, default: null },
    doneBy: { type: PersonSchema, default: null },
    // Where the finished video or post can be seen.
    link: { type: String, maxlength: 500, default: '' },
    routine: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true, versionKey: false, collection: 'teamtasks' },
);
TeamTaskSchema.index({ dueDate: 1, status: 1 });
TeamTaskSchema.index({ doneDate: 1 });
TeamTaskSchema.index({ 'books.productId': 1 });
TeamTaskSchema.index({ updatedAt: -1 });
// One copy per repeating task and day, even if two people open the page at once.
TeamTaskSchema.index(
  { routine: 1, dueDate: 1 },
  { unique: true, partialFilterExpression: { routine: { $type: 'objectId' } } },
);

export const TeamRoutineSchema = new Schema(
  {
    ...details(),
    repeat: { type: String, enum: ['daily', 'workdays', 'weekly'], required: true },
    // Weekly tasks come back on this day's weekday.
    anchorDate: { type: String, required: true },
    // Copies exist up to and including this day.
    lastDate: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false, collection: 'teamroutines' },
);
TeamRoutineSchema.index({ active: 1, lastDate: 1 });

// Books the team is working on. A book not in the shop yet has only a title.
export const TeamBookSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, default: null },
    title: { type: String, required: true },
    kind: { type: String, enum: ['product', 'package'], default: 'product' },
    image: { type: String, default: '' },
    note: { type: String, maxlength: 2000, default: '' },
    status: { type: String, enum: ['next', 'doing', 'done'], default: 'next' },
    assignee: { type: PersonSchema, default: null },
    createdBy: { type: PersonSchema, default: null },
    startedDate: { type: String, default: null },
    doneDate: { type: String, default: null },
    doneAt: { type: Date, default: null },
    doneBy: { type: PersonSchema, default: null },
  },
  { timestamps: true, versionKey: false, collection: 'teambooks' },
);
TeamBookSchema.index({ status: 1, doneAt: -1 });

// Employees see only their own tasks unless an owner switches this on.
export const TeamTaskAccessSchema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, required: true, unique: true },
    seeAll: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false, collection: 'teamtaskaccess' },
);
