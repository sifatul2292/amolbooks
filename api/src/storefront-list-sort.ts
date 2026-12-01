// Shop book lists (all books, category, publisher and author pages) are requested by the
// compiled storefront with sort { createdAt: -1 } (newest first), and there is no Angular
// source to change that. The /storefront-catalog proxy swaps that one sort for the curated
// order: Amol Books titles come first (newest first), followed by the existing priority
// order (best sellers, set by scripts/curate-product-order.cjs). Searches keep their
// own ranking and any other sort the storefront asks for is left untouched.
export const CURATED_LIST_SORT = { __amolBooksFirst: -1, __amolBooksNewest: -1, priority: -1, createdAt: -1 };

const ownPublisher = { $or: [
  { $in: ['$publisher.name', ['আমল বুকস', 'Amol Books', 'Amolbooks']] },
  { $in: ['$publisher.slug', ['আমল-বুকস', 'amol-books', 'amolbooks']] },
] };
// Computed before pagination; no product priorities or publisher records are rewritten.
export const AMOL_BOOKS_SORT_FIELDS = {
  __amolBooksFirst: { $cond: [ownPublisher, 1, 0] },
  __amolBooksNewest: { $cond: [ownPublisher, '$createdAt', null] },
};

export function curatedListRequest(body: any, searchQuery?: string | null): any {
  if (!body || typeof body !== 'object' || (searchQuery && String(searchQuery).trim())) return body;
  const sort = body.sort;
  const newestFirst = sort && typeof sort === 'object' && Object.keys(sort).length === 1 && Number(sort.createdAt) === -1;
  if (!newestFirst || body.filter?.status !== 'publish') return body;
  return { ...body, sort: { ...CURATED_LIST_SORT } };
}
