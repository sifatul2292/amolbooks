// Books this shopper looked at, newest first. Same storage key as the current shop, so the
// history carries over.
const KEY = 'ab-recently-viewed-products';

export function recentIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(ids) ? ids.map(String).filter((id) => /^[a-f0-9]{24}$/i.test(id)) : [];
  } catch { return []; }
}

export function rememberViewed(id: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...recentIds().filter((v) => v !== id)].slice(0, 12))); } catch { /* storage blocked */ }
}
