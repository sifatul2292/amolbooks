/** A copy of the cover travels to the cart icon, so the shopper sees where the book went. */
export function flyToCart(from: Element | null | undefined) {
  const cover = from?.querySelector<HTMLImageElement>('.bk-b3-front img, img.bk-cover');
  const cart = document.querySelector('.bk-cart');
  if (!cover?.currentSrc || !cart || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = cover.getBoundingClientRect();
  const b = cart.getBoundingClientRect();
  if (!a.width || !b.width || b.bottom < 0) return;

  const copy = document.createElement('img');
  copy.src = cover.currentSrc;
  copy.alt = '';
  copy.className = 'bk-fly';
  Object.assign(copy.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(copy);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const flight = copy.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.7 - 40}px) scale(.55) rotate(-8deg)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(6deg)`, opacity: 0.4 },
  ], { duration: 680, easing: 'cubic-bezier(.45, .05, .35, 1)' });
  flight.onfinish = flight.oncancel = () => copy.remove();
}
