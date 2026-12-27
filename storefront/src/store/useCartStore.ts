import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { sellingPrice } from '@/lib/product';
import type { Product } from '@/types';

export interface CartLine {
  /** Product id, or package id when product.isPackage. */
  _id: string;
  product: Product;
  quantity: number;
}

interface CartStore {
  items: CartLine[];
  addItem: (product: Product, quantity?: number) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  setItems: (items: CartLine[]) => void;
  clearCart: () => void;
  /** Puts the shop's current prices and stock on what is already in the cart; drops what is no longer sold. */
  refreshProducts: (fresh: Product[], gone?: string[]) => void;
}

/** Only what the cart shows and the order needs, so storage stays small. */
const slim = (p: Product): Product => ({
  _id: p._id, name: p.name, slug: p.slug, images: (p.images || []).slice(0, 1), isPackage: p.isPackage,
  salePrice: p.salePrice, discountAmount: p.discountAmount, discountType: p.discountType,
  weight: p.weight, quantity: p.quantity, trackQuantity: p.trackQuantity,
  author: p.author, category: p.category, publisher: p.publisher,
});

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      addItem: (product, quantity = 1) => {
        const items = get().items;
        set({
          items: items.some((l) => l._id === product._id)
            ? items.map((l) => (l._id === product._id ? { ...l, product: slim(product), quantity: l.quantity + quantity } : l))
            : [...items, { _id: product._id, product: slim(product), quantity }],
        });
      },
      removeItem: (id) => set({ items: get().items.filter((l) => l._id !== id) }),
      updateQuantity: (id, quantity) => set({
        items: quantity <= 0
          ? get().items.filter((l) => l._id !== id)
          : get().items.map((l) => (l._id === id ? { ...l, quantity } : l)),
      }),
      setItems: (items) => set({ items: items.map((l) => ({ ...l, product: slim(l.product) })) }),
      clearCart: () => set({ items: [] }),
      refreshProducts: (fresh, gone = []) => {
        const byId = new Map(fresh.map((p) => [p._id, p]));
        set({
          items: get().items.filter((l) => !gone.includes(l._id)).map((l) => {
            const now = byId.get(l._id);
            return now ? { ...l, product: slim({ ...l.product, ...now }) } : l;
          }),
        });
      },
    }),
    { name: 'amolbooks-cart' },
  ),
);

export const cartTotal = (items: CartLine[]): number => items.reduce((sum, l) => sum + sellingPrice(l.product) * l.quantity, 0);
export const cartCount = (items: CartLine[]): number => items.reduce((sum, l) => sum + l.quantity, 0);
