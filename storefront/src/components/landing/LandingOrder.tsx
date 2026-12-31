'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Field from '@/components/shop/Field';
import { IcCash } from '@/components/shop/icons';
import { getAddresses, getProfile } from '@/lib/account';
import api from '@/lib/api';
import { DELIVERY_DAYS, cleanPhone, deliveryFee, isMobile, metaCityOf, placeOf, type DeliveryArea } from '@/lib/delivery';
import { hasFreeDelivery } from '@/lib/freeDelivery';
import { giftState } from '@/lib/gift';
import { forgetPurchase, itemOf, preparePurchase, trackCheckout, trackChoice, trackPayment, trackShipping } from '@/lib/gtm';
import { dropDraft, readDraft, saveDraft } from './draft';
import type { Landing } from '@/lib/landings';
import { nextBox, showBox, useFilledBoxes } from '@/lib/orderForm';
import { ONLINE_PAYMENT, onlinePaymentOn, openPayment, paymentPage, pendingOrder, rememberPending, retryPayment } from '@/lib/onlinePayment';
import { bnNum, sellingPrice, taka } from '@/lib/product';
import { pushCart } from '@/lib/serverCart';
import { getGiftOffer, getShipping } from '@/lib/shopData';
import { attribution, note, rememberCustomer } from '@/lib/visitor';
import { useUnfinishedOrder } from '@/lib/useUnfinishedOrder';
import { useAuthStore } from '@/store/useAuthStore';
import { useCartStore } from '@/store/useCartStore';
import type { Product } from '@/types';

const COD = 'cash_on_delivery';
interface Quote { grandTotal: number; deliveryCharge: number; bookTotal: number; items: { item_id: string; item_name: string; price: number; quantity: number; isGift?: boolean }[] }
type Name = 'name' | 'phone' | 'address' | 'note';
const EMPTY: Record<Name, string> = { name: '', phone: '', address: '', note: '' };
const TRY = 'ab_collection_try';

/** The same order sent twice carries the same number, so the server keeps only one. */
const requestIdFor = (order: string): string => {
  try {
    const last = JSON.parse(sessionStorage.getItem(TRY) || 'null');
    if (last?.order === order) return last.id;
  } catch { /* start a new one */ }
  const id = `collection_${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  try { sessionStorage.setItem(TRY, JSON.stringify({ order, id })); } catch { /* storage blocked */ }
  return id;
};

/** A package is billed like the cart, not like a collection: the same sums as on the checkout page. */
async function packQuote(line: { product: Product; quantity: number }, zone: DeliveryArea): Promise<Quote> {
  const [shipping, offer] = await Promise.all([getShipping(), getGiftOffer()]);
  const { product, quantity } = line;
  const bookTotal = sellingPrice(product) * quantity;
  const deliveryCharge = hasFreeDelivery([line]) ? 0 : deliveryFee(shipping, zone, 0, bookTotal);
  const gift = giftState(offer, [{ _id: product._id, ...line }])?.earned ? offer?.giftProduct : null;
  return {
    bookTotal, deliveryCharge, grandTotal: bookTotal + deliveryCharge,
    items: [
      { item_id: product._id, item_name: product.name, price: sellingPrice(product), quantity },
      ...(gift ? [{ item_id: gift._id, item_name: gift.name || 'নোটবুক', price: 0, quantity: 1, isGift: true }] : []),
    ],
  };
}

/** `pack`: the one line is a special package, sold in any number of copies. */
export default function LandingOrder({ landing, lines, pack = false, onGift, children }: { pack?: boolean; landing: Pick<Landing, 'key' | 'single' | 'free' | 'noGift'>; lines: { product: Product; quantity: number }[]; onGift?: (added: boolean) => void; children?: ReactNode }) {
  const router = useRouter();
  const { user, token } = useAuthStore();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState(EMPTY);
  const [area, setArea] = useState<DeliveryArea | null>(null);
  const [onlineOn, setOnlineOn] = useState(false);
  const [pay, setPay] = useState<string>(COD);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [problem, setProblem] = useState('');
  const [again, setAgain] = useState(0);
  const [sending, setSending] = useState(false);
  const started = useRef(false);
  const shippingTracked = useRef(false);
  const paymentTracked = useRef(false);
  const ledToForm = useRef(false);
  const doneFields = useRef(new Set<Name>());
  const formRef = useRef<HTMLFormElement>(null);
  const [near, setNear] = useState(false);
  const [restored, setRestored] = useState(false);
  const draftKey = `ab_landing_form_${landing.key}`;

  useEffect(() => { onlinePaymentOn().then(setOnlineOn); }, []);

  const place = useMemo(() => placeOf(form.address), [form.address]);
  // "Dhaka" with no area named is Dhaka city, as at the checkout, unless the shopper says otherwise.
  const zone: DeliveryArea = place?.zone ?? area ?? (place?.district === 'dhaka' ? 'inside' : 'outside');
  const cart = lines.map((l) => ({ _id: l.product._id, ...l }));
  const books = {
    collection: landing.key,
    bookSlugs: lines.map((l) => l.product.slug),
    ...(landing.single && lines[0] ? { quantity: lines[0].quantity } : {}),
  };
  const where = { shippingAddress: form.address.trim(), deliveryOptions: zone === 'inside' ? '1' : '2' };
  const asked = JSON.stringify(pack ? { ...books, zone } : { ...books, ...where });

  // The server works out the price and the delivery charge; the page only shows them.
  useEffect(() => {
    const body = JSON.parse(asked);
    setQuote(null);
    setProblem('');
    if (body.bookSlugs.length === 0) return;
    let old = false;
    const timer = setTimeout(async () => {
      try {
        const next = pack ? await packQuote(lines[0], zone) : (await api.post('/order/collection-quote', body)).data.data;
        if (!old) setQuote(next);
      } catch { if (!old) setProblem('হিসাব পাওয়া যায়নি।'); }
    }, pack ? 0 : 400);
    return () => { old = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `asked` holds the lines and the area
  }, [asked, again]);

  const set = (field: Name, value: string) => {
    if (!started.current) { started.current = true; trackCheckout(cart); }
    setForm((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: '' }));
  };
  const catchUp = useFilledBoxes('lo', form, set);

  const bookCount = lines.reduce((n, l) => n + l.quantity, 0);
  const settleUnfinished = useUnfinishedOrder(!sending && started.current ? {
    name: form.name.trim(), phoneNo: form.phone, shippingAddress: form.address.trim(), note: form.note.trim() || undefined, paymentType: pay,
    ...(quote ? { deliveryCharge: quote.deliveryCharge, subTotal: quote.bookTotal, grandTotal: quote.grandTotal } : {}), lines,
    ...(pack && user ? { user: user._id } : {}),
  } : null, pack && Boolean(token));

  const shopper = { name: form.name, phone: form.phone, city: metaCityOf(form.address) };
  const reportShipping = () => {
    if (shippingTracked.current || !quote) return;
    shippingTracked.current = true;
    trackShipping(cart, zone, quote.deliveryCharge === 0);
  };
  const addressReady = Boolean(quote) && started.current && form.name.trim().length >= 2 && isMobile(form.phone) && form.address.trim().length >= 5;
  useEffect(() => {
    if (!addressReady) return;
    const timer = setTimeout(() => { rememberCustomer(shopper).catch(() => {}); reportShipping(); }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressReady, form, zone]);
  const fieldDone = (field: Name) => {
    if (doneFields.current.has(field) || !form[field].trim() || (field === 'phone' && !isMobile(form.phone))) return;
    doneFields.current.add(field);
    trackChoice('checkout_field_completed', { collection: landing.key, field_name: { name: 'name', phone: 'phoneNo', address: 'shippingAddress', note: 'note' }[field] });
  };

  // A signed-in shopper starts with their own name, number and main address.
  useEffect(() => {
    if (!pack || !token) return;
    Promise.all([getProfile(), getAddresses()]).then(([me, homes]) => {
      const home = homes.find((a) => a.setDefaultAddress) ?? homes[0];
      setForm((d) => ({
        ...d, name: d.name || home?.name || me?.name || '', phone: d.phone || cleanPhone(home?.phone || me?.phoneNo || ''),
        address: d.address || [home?.address, home?.city].filter(Boolean).join(', '),
      }));
    }).catch(() => {});
  }, [pack, token]);

  // What was typed is still there after a reload or a look at another page.
  useEffect(() => {
    const old = readDraft<{ form?: Partial<typeof EMPTY>; picked?: DeliveryArea }>(draftKey);
    if (old?.form) setForm((d) => ({ ...d, ...old.form }));
    if (old?.picked) setArea(old.picked);
    setRestored(true);
  }, [draftKey]);
  useEffect(() => { if (restored && !sending) saveDraft(draftKey, { form, picked: area ?? undefined }); }, [restored, sending, draftKey, form, area]);

  // On phones the bar at the bottom leads to the form, and sends it once the form is on screen.
  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '0px 0px -35% 0px' });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const goToPayment = async (id: string, orderNumber?: string) => {
    try { await (orderNumber ? openPayment(orderNumber, form.phone) : retryPayment(id)); } catch { router.push(paymentPage(id, 'init_failed')); }
  };

  /** The server bills a signed-in shopper from their saved cart, so it holds only the package for a moment. */
  const placePack = async () => {
    const [line] = cart;
    const mine = useCartStore.getState().items;
    if (token) await pushCart([line]);
    try {
      const res = await api.post(`/order/add-order-by-${token ? 'user' : 'anonymous'}`, {
        name: form.name.trim(), phoneNo: form.phone, shippingAddress: form.address.trim(), note: form.note.trim() || undefined,
        paymentType: pay, deliveryCharge: quote!.deliveryCharge, subTotal: quote!.bookTotal, grandTotal: quote!.grandTotal,
        carts: [line._id], cartData: [{ specialPackage: line._id, selectedQty: line.quantity, cartType: 1 }], attribution: attribution(),
      });
      if (!res.data?.success || !res.data?.data?._id) throw Object.assign(new Error('not placed'), { response: { data: res.data } });
      return res;
    } finally { if (token) pushCart(mine).catch(() => {}); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending || !quote) return;
    // Text the page did not know of can change the delivery charge, so the sums are made again first.
    const button = (e.currentTarget as HTMLFormElement).querySelector<HTMLButtonElement>('button[type=submit]');
    if (catchUp()) { setTimeout(() => button?.click()); return; }
    // The first press on an untouched form leads to it; nothing has gone wrong yet.
    if (!ledToForm.current && Object.values(form).every((text) => !text.trim())) { ledToForm.current = true; showBox('lo-name'); return; }
    const next = {
      name: form.name.trim() ? '' : 'আপনার নাম লিখুন',
      phone: isMobile(form.phone) ? '' : 'নম্বরটি ০১ দিয়ে শুরু ১১ সংখ্যার হতে হবে',
      address: form.address.trim() ? '' : 'ডেলিভারির ঠিকানা লিখুন',
      note: '',
    };
    setErrors(next);
    const bad = (Object.keys(next) as Name[]).find((f) => next[f]);
    if (bad) { note('e', (Object.keys(next) as Name[]).filter((f) => next[f]).join(',')); showBox(`lo-${bad}`); return; }
    setSending(true);
    note('o');
    setProblem('');
    reportShipping();
    if (!paymentTracked.current) {
      paymentTracked.current = true;
      rememberCustomer(shopper).catch(() => {}).then(() => trackPayment(cart, pay === ONLINE_PAYMENT));
    }
    const body = { ...books, ...where, name: form.name.trim(), phoneNo: form.phone, paymentType: pay, expectedTotal: quote.grandTotal, ...(form.note.trim() ? { note: form.note.trim() } : {}) };
    const same = JSON.stringify(body);
    try {
      await settleUnfinished(); // an unfinished entry must not arrive after the order that clears it
      const waiting = pay === ONLINE_PAYMENT ? pendingOrder(same) : '';
      if (waiting) { await goToPayment(waiting); return; }
      const res = pack ? await placePack() : await api.post('/order/collection-checkout', { ...body, requestId: requestIdFor(same), attribution: attribution() });
      const order: { _id: string; orderId: string; grandTotal?: number } = res.data.data;
      forgetPurchase();
      preparePurchase({
        online: pay === ONLINE_PAYMENT,
        ...shopper, orderId: order.orderId, grandTotal: order.grandTotal ?? quote.grandTotal, shipping: quote.deliveryCharge,
        items: quote.items.filter((i) => !i.isGift).map((i) => {
          const line = lines.find((l) => l.product._id === i.item_id);
          return line ? { ...itemOf(line.product, i.quantity), price: i.price } : { ...i };
        }) as ReturnType<typeof itemOf>[],
      });
      if (pay === ONLINE_PAYMENT) { rememberPending(order._id, same); await goToPayment(order._id, order.orderId); return; }
      try { sessionStorage.removeItem(TRY); } catch { /* storage blocked */ }
      dropDraft(draftKey);
      dropDraft(`ab_landing_books_${landing.key}`);
      router.push(`/checkout/order-success/${order._id}?collection=${landing.key}`);
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      note('x', String(status ?? 'no answer'));
      setSending(false);
      if (pack) {
        // The server's own words are in English unless they are written for shoppers.
        const said = [(err as { response?: { data?: { message?: string | string[] } } }).response?.data?.message].flat().find((m) => typeof m === 'string' && /[\u0980-\u09FF]/.test(m));
        setProblem(said || 'অর্ডারটি পাঠানো গেল না। আবার চেষ্টা করুন, না হলে আমাদের ফোন করুন।');
      } else if (status === 400 || status === 409) { setProblem('মূল্য, ডেলিভারি বা স্টক বদলেছে। নতুন মোট দেখে আবার নিশ্চিত করুন।'); setTimeout(() => setAgain((n) => n + 1), 2500); }
      else setProblem('অর্ডার নিশ্চিত করা যায়নি। আবার চাপলে একই অর্ডার যাচাই হবে, নতুন অর্ডার তৈরি হবে না।');
    }
  };

  const input = (field: Name) => ({
    id: `lo-${field}`, value: form[field], onBlur: () => fieldDone(field), 'aria-invalid': Boolean(errors[field]) || undefined,
    'aria-describedby': errors[field] ? `lo-${field}-note` : undefined,
  });
  const gift = quote?.items.find((i) => i.isGift);
  const hasGift = Boolean(gift);
  useEffect(() => { onGift?.(hasGift); }, [hasGift, onGift]);

  return (
    <form ref={formRef} className="bk-co-grid bk-co-grid--pay" onSubmit={submit} onKeyDown={nextBox} noValidate>
      <div className="bk-co-main">
        <section className="bk-co-form">
          <h2>এখানেই অর্ডার করুন</h2>
          <div className="bk-two">
            <Field id="lo-name" label="আপনার নাম" error={errors.name}><input {...input('name')} maxLength={100} autoComplete="name" enterKeyHint="next" onChange={(e) => set('name', e.target.value)} /></Field>
            <Field id="lo-phone" label="মোবাইল নম্বর" error={errors.phone}><input {...input('phone')} type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" placeholder="01XXXXXXXXX" onChange={(e) => set('phone', cleanPhone(e.target.value))} /></Field>
          </div>
          <Field id="lo-address" label="পুরো ঠিকানা" error={errors.address}><textarea {...input('address')} rows={3} maxLength={500} autoComplete="street-address" placeholder="বাসা, রোড, এলাকা, থানা, জেলা" onChange={(e) => set('address', e.target.value)} /></Field>
          <fieldset className="bk-area">
            <legend>ডেলিভারি এলাকা</legend>
            {([['inside', 'ঢাকা সিটির ভেতরে'], ['outside', 'ঢাকা সিটির বাইরে']] as const).map(([value, label]) => (
              <label key={value}><input type="radio" name="lo-area" checked={zone === value} onChange={() => setArea(value)} /><span><b>{label}</b><small>{DELIVERY_DAYS[value]}</small></span></label>
            ))}
            {place?.zone && <p role="status">ঠিকানায় <b>{place.label}</b> আছে, সেই অনুযায়ী এলাকা ধরা হয়েছে।</p>}
          </fieldset>
          <Field id="lo-note" label="নির্দেশনা (না দিলেও চলবে)"><input {...input('note')} maxLength={500} onChange={(e) => set('note', e.target.value)} /></Field>
          {onlineOn ? (
            <fieldset className="bk-area bk-pay">
              <legend>পেমেন্ট</legend>
              <label><input type="radio" name="lo-pay" checked={pay === COD} onChange={() => setPay(COD)} /><span><b>ক্যাশ অন ডেলিভারি</b><small>বই হাতে পেয়ে টাকা দেবেন</small></span></label>
              <label><input type="radio" name="lo-pay" checked={pay === ONLINE_PAYMENT} onChange={() => setPay(ONLINE_PAYMENT)} /><span><b>অনলাইন পেমেন্ট</b><small>বিকাশ, নগদ, রকেট বা কার্ড</small></span></label>
            </fieldset>
          ) : <p className="bk-cod"><IcCash size={24} /><span><b>ক্যাশ অন ডেলিভারি</b>বই হাতে পেয়ে টাকা দেবেন।</span></p>}
        </section>
      </div>
      <aside className="bk-co-side" aria-label="অর্ডারের সারাংশ">
        <section className="bk-co-total" id="summary">
          <h2>{pack ? 'আপনার প্যাকেজ' : 'আপনার বই'}</h2>
          {children}
          {lines.length === 0 ? <p className="bk-muted">অন্তত একটি বই বেছে নিন।</p> : (
            <dl aria-live="polite">
              {lines.map((l) => <div key={l.product._id}><dt>{l.product.name}{l.quantity > 1 && ` × ${bnNum(l.quantity)}`}</dt><dd>{taka(sellingPrice(l.product) * l.quantity)}</dd></div>)}
              {gift && <div><dt>{gift.item_name}</dt><dd>ফ্রি</dd></div>}
              {quote && quote.bookTotal < lines.reduce((n, l) => n + sellingPrice(l.product) * l.quantity, 0) && <div><dt>পুরো সেটে বইয়ের দাম</dt><dd>{taka(quote.bookTotal)}</dd></div>}
              <div><dt>ডেলিভারি</dt><dd>{quote ? (quote.deliveryCharge === 0 ? 'ফ্রি' : taka(quote.deliveryCharge)) : '…'}</dd></div>
              <div><dt>মোট দেবেন</dt><dd>{quote ? taka(quote.grandTotal) : '…'}</dd></div>
            </dl>
          )}
          <p className="bk-muted">{landing.free}।{landing.noGift && ' এই সংগ্রহে ফ্রি নোটবুক প্রযোজ্য নয়।'}</p>
          {problem && <p className="bk-form-error" role="alert">{problem} {!quote && <button type="button" className="bk-text-btn" onClick={() => setAgain((n) => n + 1)}>হিসাব আবার দেখুন</button>}</p>}
          {/* Stays at the bottom edge on phones, sits in this box on larger screens. */}
          <div className={`bk-paybar bk-lp-bar${near ? '' : ' is-away'}`}>
            <p>{quote ? taka(near ? quote.grandTotal : quote.bookTotal) : '…'}<small>{near ? 'ডেলিভারিসহ মোট' : `${bnNum(bookCount)}টি ${pack ? 'প্যাকেজ' : 'বই'} · ${quote?.deliveryCharge === 0 ? 'ফ্রি ডেলিভারি' : 'ডেলিভারি চার্জ আলাদা'}`}</small></p>
            <a href="#order" className="bk-btn bk-btn--go">অর্ডার করুন</a>
            <button type="submit" className="bk-btn bk-btn--go" disabled={sending || !quote}>{sending ? <><span className="bk-spin" />অর্ডার যাচ্ছে</> : pay === ONLINE_PAYMENT ? 'পেমেন্ট করুন' : 'অর্ডার করুন'}{!sending && quote && <span className="bk-lp-sum"> · {taka(quote.grandTotal)}</span>}</button>
          </div>
        </section>
      </aside>
    </form>
  );
}
