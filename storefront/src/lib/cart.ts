import { CART_ADDED } from '@/lib/catalog';
import { flyToCart } from '@/lib/flyToCart';
import { trackAdd } from '@/lib/gtm';
import { useCartStore } from '@/store/useCartStore';
import type { Product } from '@/types';

export interface Added { product: Product; quantity: number; more: number }

/** Every "add to cart" goes through here: cart, tracking, and the popup that confirms it. */
export function addToCart(product: Product, quantity = 1, from?: Element | null): void {
  addAllToCart([{ product, quantity }], from);
}

/** "Order now": straight to checkout, so no popup. A book already in the cart is not added twice. */
export function addForCheckout(product: Product, quantity = 1): void {
  const { items, addItem, updateQuantity } = useCartStore.getState();
  const inCart = items.find((l) => l._id === product._id);
  if (inCart) { if (inCart.quantity !== quantity) updateQuantity(product._id, quantity); return; }
  addItem(product, quantity);
  trackAdd({ product, quantity });
}

export function addAllToCart(lines: { product: Product; quantity: number }[], from?: Element | null): void {
  if (!lines.length) return;
  const { addItem } = useCartStore.getState();
  lines.forEach((l) => addItem(l.product, l.quantity));
  trackAdd(...lines);
  flyToCart(from);
  window.dispatchEvent(new CustomEvent<Added>(CART_ADDED, { detail: { ...lines[0], more: lines.length - 1 } }));
}
