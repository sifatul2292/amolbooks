// Books a guest had put in the cart of the shop before this one (until 2026-12). It is still in their
// browser under another name; signed-in customers' carts are on the server and need nothing here.
import { packageAsProduct } from '@/lib/product';
import { mergeCarts } from '@/lib/serverCart';
import { booksByIds, findPackage } from '@/lib/shopData';
import { useCartStore, type CartLine } from '@/store/useCartStore';

const OLD_CART = 'Amolbooks_USER_CART_1';
const MOVED = 'amolbooks-old-cart-moved';

interface OldLine { product?: string | { _id?: string }; specialPackage?: string | { _id?: string }; selectedQty?: number; cartType?: number }

const idOf = (value: OldLine['product']): string => String((typeof value === 'object' ? value?._id : value) || '');

/** Each old cart once: a book taken out here must not come back. The old copy stays as it was. */
export async function bringOldCart(): Promise<void> {
  let saved: string;
  let old: OldLine[];
  try {
    saved = localStorage.getItem(OLD_CART) || '';
    if (!saved || saved === localStorage.getItem(MOVED)) return;
    old = JSON.parse(saved);
  } catch { return; }
  if (!Array.isArray(old)) return;

  const wanted = new Map<string, { isPackage: boolean; quantity: number }>();
  for (const line of old) {
    const isPackage = Number(line?.cartType) === 1;
    const id = idOf(isPackage ? line?.specialPackage : line?.product);
    if (/^[a-f0-9]{24}$/i.test(id)) wanted.set(id, { isPackage, quantity: Math.max(1, Math.floor(Number(line.selectedQty)) || 1) });
  }
  const ids = (packages: boolean) => [...wanted].filter(([, l]) => l.isPackage === packages).map(([id]) => id);
  // Books in one request, packages one by one: a package that is no longer there must not hold back the rest.
  const [books, packs] = await Promise.all([
    booksByIds(ids(false)),
    Promise.all(ids(true).map((id) => findPackage(id).catch(() => null))),
  ]);
  const products = [...books, ...packs.flatMap((p) => (p && p.status !== 'draft' ? [packageAsProduct(p)] : []))];
  const lines: CartLine[] = products.map((product) => ({ _id: product._id, product, quantity: wanted.get(product._id)?.quantity || 1 }));

  // Nothing found is as likely a bad moment as an empty cart: leave it for the next page to try again.
  if (!lines.length) return;
  localStorage.setItem(MOVED, saved);
  const store = useCartStore.getState();
  store.setItems(mergeCarts(store.items, lines));
}
