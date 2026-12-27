// Books taken together, counted from orders (api/src/pages/product/bought-with.util.ts).
// Pure rules only, no database. Needs `api/dist` (npm run build), or pass another dist folder.
const assert = require('node:assert/strict');
const path = require('node:path');
const dist = path.resolve(process.argv[2] || path.join(__dirname, '../api/dist'));
const { buildBoughtWith, holdsSameBook } = require(path.join(dist, 'pages/product/bought-with.util'));

const order = (phoneNo, ...ids) => ({ phoneNo, orderedItems: ids.map((id) => (typeof id === 'string' ? { _id: id } : id)) });
const gift = { _id: 'notebook', isGift: true };
const table = buildBoughtWith([
  order('01700000001', 'quran', 'pm', gift),
  order('01700000002', 'quran', 'pm', gift),
  order('01700000003', 'quran', 'pm', gift),
  order('01700000004', 'quran', 'pm', 'dua'),
  order('01700000005', 'quran', 'dua', 'dua'),
  order('01700000006', 'quran', 'dua'),
  // One customer, many orders, three ways of writing the number: still one customer.
  ...['01700000007', '+8801700000007', '88 01700-000007', '01700000007', '01700000007'].map((phone) => order(phone, 'quran', 'rare')),
  // A library order is not a habit.
  ...['1', '2', '3', '4'].map((n) => order(`0180000000${n}`, 'quran', ...Array.from({ length: 20 }, (_, i) => `bulk${i}`))),
  order('01700000008', 'quran'),
  { phoneNo: '01700000009' },
]);
assert.deepEqual(table.get('quran'), ['pm', 'dua'], 'Most customers first; gifts, one repeat buyer and bulk orders do not count');
assert.deepEqual(table.get('pm'), ['quran'], 'It works both ways');
assert.equal(table.has('rare'), false);
assert.equal(table.has('notebook'), false);
assert.equal(buildBoughtWith([]).size, 0);
assert.equal(holdsSameBook('প্রোডাক্টিভ মুসলিম', 'প্রোডাক্টিভ মুসলিম + দ্য বারাকাহ ইফেক্ট'), true, 'A set with the book in it');
assert.equal(holdsSameBook('সম্পদ ও রিজিকের গোপন রহস্য (হার্ডকভার)', 'সম্পদ ও রিজিকের গোপন রহস্য'), true, 'Another binding');
assert.equal(holdsSameBook('প্রোডাক্টিভ মুসলিম', 'দ্য বারাকাহ ইফেক্ট'), false);
assert.equal(holdsSameBook('', 'x'), false);
console.log('bought-with: all checks passed');
