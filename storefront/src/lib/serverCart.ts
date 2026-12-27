// A signed-in customer's cart also lives on the server, and that copy is what the API bills.
// The page's cart is the one people edit; it is written to the server when it settles.
import api from '@/lib/api';
import type { CartLine } from '@/store/useCartStore';
import type { Product } from '@/types';

interface ServerLine { _id: string; cartType?: number; product?: Product; selectedQty: number }

const read = async (): Promise<ServerLine[]> => (await api.get('/cart/get-carts-by-user')).data?.data || [];

export async function pullCart(): Promise<CartLine[]> {
  return (await read())
    .filter((l) => l.product?._id)
    .map((l) => ({ _id: l.product!._id, product: { ...l.product!, isPackage: l.cartType === 1 }, quantity: l.selectedQty || 1 }));
}

/** Makes the server's cart equal to `lines`. One at a time, so two edits never cross. */
let queue: Promise<void> = Promise.resolve();
export const pushCart = (lines: CartLine[]): Promise<void> => {
  const next = queue.catch(() => {}).then(() => write(lines));
  queue = next;
  return next;
};

async function write(lines: CartLine[]): Promise<void> {
  const saved = await read();
  const wanted = new Map(lines.map((l) => [l._id, l]));
  const kept = new Set<string>();
  for (const line of saved) {
    const id = line.product?._id || '';
    const want = wanted.get(id);
    if (!want || kept.has(id)) { await api.delete(`/cart/delete/${line._id}`); continue; }
    kept.add(id);
    if (want.quantity !== line.selectedQty) await api.put(`/cart/update/${line._id}`, { selectedQty: want.quantity });
  }
  for (const line of lines) {
    if (kept.has(line._id)) continue;
    await api.post('/cart/add-to-cart', line.product.isPackage
      ? { specialPackage: line._id, cartType: 1, selectedQty: line.quantity }
      : { product: line._id, cartType: 0, selectedQty: line.quantity });
  }
}

export const mergeCarts = (here: CartLine[], there: CartLine[]): CartLine[] => {
  const ids = new Set(here.map((l) => l._id));
  return [...here, ...there.filter((l) => !ids.has(l._id))];
};
