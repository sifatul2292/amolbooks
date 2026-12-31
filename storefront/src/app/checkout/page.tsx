'use client';

import { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from '@/components/common/Link';
import toast from 'react-hot-toast';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import BookCover from '@/components/shop/BookCover';
import ConfirmDialog, { type Question } from '@/components/shop/ConfirmDialog';
import Field from '@/components/shop/Field';
import GiftNote from '@/components/shop/GiftNote';
import { IcBack, IcBag, IcCash, IcCheck, IcGift, IcMinus, IcPlus, IcTrash } from '@/components/shop/icons';
import { getAddresses, getProfile } from '@/lib/account';
import api from '@/lib/api';
import core from '@/lib/delivery-zone-core';
import { DELIVERY_DAYS, cleanPhone, deliveryFee as feeFor, gramsOf, isMobile, metaCityOf, placeOf, type DeliveryArea } from '@/lib/delivery';
import { hasFreeDelivery } from '@/lib/freeDelivery';
import { forgetPurchase, itemOf, preparePurchase, trackCheckout, trackPayment, trackRemove, trackShipping } from '@/lib/gtm';
import { nextBox, showBox, useFilledBoxes } from '@/lib/orderForm';
import { ONLINE_PAYMENT, forgetPending, onlinePaymentOn, openPayment, paymentPage, pendingOrder, rememberPending, retryPayment } from '@/lib/onlinePayment';
import { bnNum, coverImage, firstOf, listPrice, sellingPrice, taka } from '@/lib/product';
import { useUnfinishedOrder } from '@/lib/useUnfinishedOrder';
import { pushCart } from '@/lib/serverCart';
import { getShipping, whatsappUpdatesOn } from '@/lib/shopData';
import { useFreshCart } from '@/lib/useFreshCart';
import { useGift } from '@/lib/useGift';
import { attribution, note, rememberCustomer } from '@/lib/visitor';
import { useAuthStore } from '@/store/useAuthStore';
import { cartCount, cartTotal, useCartStore } from '@/store/useCartStore';
import type { Product, ShippingCharge } from '@/types';

const COD = 'cash_on_delivery';
/** The server adds the same amount for wrapping. */
const WRAP = 30;
const MESSAGE_MAX = 120;

type FieldName = 'senderName' | 'senderPhone' | 'name' | 'phone' | 'address' | 'message' | 'email' | 'note';
const FIELD_ORDER: FieldName[] = ['senderName', 'senderPhone', 'name', 'phone', 'address', 'message', 'email', 'note'];
const EMPTY: Record<FieldName, string> = { senderName: '', senderPhone: '', name: '', phone: '', address: '', message: '', email: '', note: '' };

function Checkout() {
  const router = useRouter();
  const wantsGift = useSearchParams().get('gift') === '1';
  const { items, clearCart, updateQuantity, removeItem } = useCartStore();
  const { user, token } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [onlineOn, setOnlineOn] = useState(false);
  const [payment, setPayment] = useState<typeof COD | typeof ONLINE_PAYMENT>(COD);
  const [shippingCharge, setShippingCharge] = useState<ShippingCharge | null>(null);
  const [pickedArea, setPickedArea] = useState<DeliveryArea | null>(null);
  const [formData, setFormData] = useState(EMPTY);
  const [errors, setErrors] = useState(EMPTY);
  const [wrap, setWrap] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [whatsapp, setWhatsapp] = useState(false);
  const [homes, setHomes] = useState<{ name?: string; phone?: string; text: string }[]>([]);
  const beginCheckoutTracked = useRef(false);
  const shippingTracked = useRef(false);
  const paymentTracked = useRef(false);
  const ledToForm = useRef(false);

  const gift = wantsGift && onlineOn;
  useFreshCart(mounted);
  const notebook = useGift(items);

  useEffect(() => {
    setMounted(true);
    document.title = 'চেকআউট | Amolbooks';
    getShipping().then(setShippingCharge).catch(() => {});
    onlinePaymentOn().then(setOnlineOn);
    whatsappUpdatesOn().then(setWhatsapp);
    // Back from the payment page: the browser may show this page as it was left.
    const back = (e: PageTransitionEvent) => { if (e.persisted) { setLoading(false); setPlaced(false); } };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  // A signed-in shopper starts with their own name, number and main address.
  useEffect(() => {
    if (!token || wantsGift) return;
    Promise.all([getProfile(), getAddresses()]).then(([me, addresses]) => {
      const home = addresses.find((a) => a.setDefaultAddress) ?? addresses[0];
      setHomes(addresses.map((a) => ({ name: a.name, phone: a.phone, text: [a.address, a.city].filter(Boolean).join(', ') })).filter((a) => a.text));
      setFormData((d) => ({
        ...d,
        name: d.name || home?.name || me?.name || '',
        phone: d.phone || cleanPhone(home?.phone || me?.phoneNo || ''),
        address: d.address || [home?.address, home?.city].filter(Boolean).join(', '),
        email: d.email || me?.email || '',
      }));
    }).catch(() => {});
  }, [token, wantsGift]);

  useEffect(() => {
    if (!mounted || beginCheckoutTracked.current || items.length === 0) return;
    beginCheckoutTracked.current = true;
    trackCheckout(items);
  }, [mounted, items]);

  // The address decides the delivery charge when it clearly names a place. Otherwise the
  // shopper's own choice stands.
  const place = useMemo(() => placeOf(formData.address), [formData.address]);

  const grams = items.reduce((sum, i) => sum + (i.product.isPackage ? 0 : gramsOf(i.product.weight) * i.quantity), 0);
  const subtotal = cartTotal(items);
  const freeDelivery = hasFreeDelivery(items);
  const usualFees = { inside: feeFor(shippingCharge, 'inside', grams, subtotal), outside: feeFor(shippingCharge, 'outside', grams, subtotal) };
  const fees = freeDelivery ? { inside: 0, outside: 0 } : usualFees;
  const deliveryLocation: DeliveryArea = place?.zone ?? pickedArea ?? 'inside';
  const deliveryFee = fees[deliveryLocation];
  // Outside Dhaka a small order pays more; say how little more brings the usual charge.
  const normalOutside = feeFor(shippingCharge, 'outside', grams);
  const smallOrder = deliveryLocation === 'outside' && deliveryFee > normalOutside;
  const areaCorrected = Boolean(place?.zone) && pickedArea !== null && pickedArea !== place!.zone;
  const wrapping = gift && wrap ? WRAP : 0;
  const grandTotal = subtotal + deliveryFee + wrapping;
  const online = onlineOn && (gift || payment === ONLINE_PAYMENT);
  const itemCount = cartCount(items);
  const saved = items.reduce((s, i) => s + (listPrice(i.product) - sellingPrice(i.product)) * i.quantity, 0);

  const orderBody = () => ({
    name: formData.name.trim(), phoneNo: formData.phone, shippingAddress: formData.address.trim(),
    email: formData.email.trim() || undefined,
    note: formData.note.trim() || undefined,
    paymentType: online ? ONLINE_PAYMENT : COD, deliveryCharge: deliveryFee, subTotal: subtotal, grandTotal,
  });

  // A gift carries the receiver's number, as the order will. The note says whom to call instead.
  const giver = gift ? `উপহারের অর্ডার, প্রাপককে ফোন করবেন না। পাঠাচ্ছেন: ${[formData.senderName.trim(), formData.senderPhone].filter(Boolean).join(', ') || 'নাম লেখা হয়নি'}` : '';
  const settleUnfinished = useUnfinishedOrder(mounted && !loading && !placed ? {
    ...orderBody(), user: user?._id, note: [giver, formData.note.trim()].filter(Boolean).join('\n') || undefined, lines: items,
  } : null, Boolean(token));

  // Whoever is buying: hashed and kept, so that later visits and the sale can be matched to the ad.
  const shopper = {
    name: gift ? formData.senderName : formData.name, phone: gift ? formData.senderPhone : formData.phone,
    email: formData.email, city: gift ? '' : metaCityOf(formData.address),
  };
  const addressReady = mounted && items.length > 0 && formData.name.trim().length >= 2 && isMobile(formData.phone) && formData.address.trim().length >= 5;
  const reportShipping = () => {
    if (shippingTracked.current) return;
    shippingTracked.current = true;
    trackShipping(items, deliveryLocation, deliveryFee === 0);
  };
  useEffect(() => {
    if (!addressReady) return;
    // A pause in typing, so that a half-written address does not decide the area.
    const timer = setTimeout(() => { rememberCustomer(shopper).catch(() => {}); reportShipping(); }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressReady, formData, deliveryLocation]);

  const setField = (field: FieldName, value: string) => {
    setFormData((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: '' }));
  };
  const catchUp = useFilledBoxes('co', formData, setField);

  if (!mounted || placed) return <div className="bk"><Header /><main className="bk-wrap bk-empty" aria-busy="true"><span className="bk-ghost bk-ghost--page" /></main><Footer /></div>;

  if (items.length === 0) {
    return (
      <div className="bk">
        <Header />
        <main className="bk-wrap bk-empty">
          <IcBag size={40} />
          <h1>কার্টে এখনো কোনো বই নেই</h1>
          <p>পছন্দের বই কার্টে নিলে এখান থেকে অর্ডার করতে পারবেন।</p>
          <Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link>
        </main>
        <Footer />
      </div>
    );
  }

  const oneLess = (product: Product, quantity: number) => { updateQuantity(product._id, quantity - 1); trackRemove(product, 1); };
  const askRemove = (product: Product, quantity: number) => setQuestion({
    title: 'অর্ডার থেকে সরাবেন?', subject: product.name, image: coverImage(product), yes: 'হ্যাঁ, সরান',
    onYes: () => { removeItem(product._id); trackRemove(product, quantity); },
  });

  const validateForm = () => {
    // On phones the order button is on screen before the form is. The first press on an untouched form
    // leads to it; nothing has gone wrong yet.
    if (!ledToForm.current && FIELD_ORDER.every((f) => !formData[f].trim())) {
      ledToForm.current = true;
      showBox(gift ? 'co-senderName' : 'co-name');
      return false;
    }
    const badPhone = (phone: string) => (!phone ? 'মোবাইল নম্বর লিখুন' : isMobile(phone) ? '' : 'নম্বরটি ০১ দিয়ে শুরু ১১ সংখ্যার হতে হবে');
    const next: Record<FieldName, string> = {
      senderName: gift && !formData.senderName.trim() ? 'আপনার নাম লিখুন' : '',
      senderPhone: gift ? badPhone(formData.senderPhone) : '',
      name: formData.name.trim() ? '' : gift ? 'যিনি উপহার পাবেন তাঁর নাম লিখুন' : 'আপনার নাম লিখুন',
      phone: badPhone(formData.phone),
      address: formData.address.trim() ? '' : 'ডেলিভারির ঠিকানা লিখুন',
      message: '',
      note: '',
      email: formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim()) ? 'ইমেইলটি ঠিক আছে কি না দেখুন, অথবা ঘরটি ফাঁকা রাখুন' : '',
    };
    setErrors(next);
    // Take the shopper straight to the first box that needs fixing.
    const firstBad = FIELD_ORDER.find((f) => next[f]);
    if (firstBad) { note('e', FIELD_ORDER.filter((f) => next[f]).join(',')); showBox(`co-${firstBad}`); }
    return !firstBad;
  };

  // The order is saved first, then paid. The cart is emptied only once it is paid.
  const goToPayment = async (id: string, orderNumber?: string) => {
    try { await (orderNumber ? openPayment(orderNumber, formData.phone) : retryPayment(id)); }
    catch { setPlaced(true); router.push(paymentPage(id, 'init_failed')); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    // Text the page did not know of can change the delivery charge, so the order is drawn again first.
    const button = (e.currentTarget as HTMLFormElement).querySelector<HTMLButtonElement>('button[type=submit]');
    if (catchUp()) { setTimeout(() => button?.click()); return; }
    if (!validateForm()) return;
    setLoading(true);
    note('o');
    reportShipping();
    if (!paymentTracked.current) {
      paymentTracked.current = true;
      rememberCustomer(shopper).catch(() => {}).then(() => trackPayment(items, online));
    }
    const { senderName, senderPhone, message, email } = formData;
    const body = {
      ...orderBody(),
      ...(gift ? { isGiftOrder: true, giftWrap: wrap, gift: { senderName: senderName.trim(), senderPhone, message: message.trim() } } : {}),
      carts: items.map((i) => i._id),
      cartData: items.map((i) => ({ [i.product.isPackage ? 'specialPackage' : 'product']: i._id, selectedQty: i.quantity, cartType: i.product.isPackage ? 1 : 0 })),
    };
    const same = JSON.stringify(body);
    try {
      await settleUnfinished();
      const waiting = online ? pendingOrder(same) : '';
      if (waiting) { await goToPayment(waiting); return; }
      // The server bills a signed-in shopper from their saved cart, so that copy is written first.
      if (token) await pushCart(items);
      const res = await api.post(`/order/add-order-by-${token ? 'user' : 'anonymous'}`, { ...body, attribution: attribution() });
      const order: { _id?: string; orderId?: string } | undefined = res.data?.data;
      if (!res.data?.success || !order?._id) throw new Error(res.data?.message || '');
      forgetPurchase();
      preparePurchase({
        online,
        orderId: order.orderId || order._id, grandTotal, shipping: deliveryFee, items: items.map((i) => itemOf(i.product, i.quantity)),
        name: gift ? senderName : formData.name, phone: gift ? senderPhone : formData.phone, email, city: metaCityOf(formData.address),
      });
      if (online) {
        rememberPending(order._id, same);
        await goToPayment(order._id, order.orderId);
        return; // the button keeps saying "opening" until the payment page appears
      }
      forgetPending();
      setPlaced(true); // the emptied cart must not flash "cart is empty" before the thank-you page
      clearCart();
      router.push(`/checkout/order-success/${order._id}`);
    } catch (err) {
      note('x', String((err as { response?: { status?: number } }).response?.status ?? 'no answer'));
      const said = (err as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
      // The server's own words are in English unless they are written for shoppers.
      const text = [said].flat().find((m) => typeof m === 'string' && /[\u0980-\u09FF]/.test(m));
      toast.error(text || 'অর্ডারটি পাঠানো গেল না। আবার চেষ্টা করুন, না হলে আমাদের ফোন করুন।');
      setLoading(false);
    }
  };

  const inputProps = (field: FieldName) => ({
    id: `co-${field}`,
    value: formData[field],
    'aria-invalid': Boolean(errors[field]) || undefined,
    'aria-describedby': errors[field] ? `co-${field}-note` : undefined,
  });

  return (
    <div className="bk bk-co">
      <Header />

      <main className="bk-wrap">
        <ol className="bk-co-steps" aria-label="অর্ডারের ধাপ">
          <li className="is-done"><Link href="/cart"><i><IcCheck size={14} /></i>কার্ট</Link></li>
          <li aria-current="step"><i>২</i>তথ্য ও পেমেন্ট</li>
          <li><i>৩</i>অর্ডার সম্পন্ন</li>
        </ol>
        <div className="bk-co-head">
          <h1>{gift ? 'উপহার পাঠান' : 'অর্ডার করুন'}</h1>
          <Link href="/cart"><IcBack size={18} />কার্টে ফিরুন</Link>
        </div>

        <form onSubmit={handleSubmit} onKeyDown={nextBox} className="bk-co-grid bk-co-grid--pay" noValidate>
          <div className="bk-co-main">
            {gift && (
              <section className="bk-co-form" aria-labelledby="co-step-gift">
                <h2 id="co-step-gift" className="bk-step"><i><IcGift size={16} /></i>কে পাঠাচ্ছেন</h2>
                <div className="bk-two">
                  <Field id="co-senderName" label="আপনার নাম" error={errors.senderName}><input {...inputProps('senderName')} maxLength={100} autoComplete="name" enterKeyHint="next" onChange={(e) => setField('senderName', e.target.value)} /></Field>
                  <Field id="co-senderPhone" label="আপনার মোবাইল নম্বর" error={errors.senderPhone}><input {...inputProps('senderPhone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" enterKeyHint="next" onChange={(e) => setField('senderPhone', cleanPhone(e.target.value))} /></Field>
                </div>
                <p className="bk-muted">নিজের জন্য কিনছেন? <Link href="/checkout" className="bk-link">সাধারণ অর্ডারে ফিরুন</Link></p>
              </section>
            )}
            <section className="bk-co-form" aria-labelledby="co-step-1">
              <h2 id="co-step-1" className="bk-step"><i>১</i>{gift ? 'যিনি উপহার পাবেন' : 'যোগাযোগ'}</h2>
              <div className="bk-two">
                <Field id="co-name" label={gift ? 'তাঁর নাম' : 'আপনার নাম'} error={errors.name}>
                  <input {...inputProps('name')} autoComplete={gift ? 'off' : 'name'} enterKeyHint="next" onChange={(e) => setField('name', e.target.value)} />
                </Field>
                <Field id="co-phone" label={gift ? 'তাঁর মোবাইল নম্বর' : 'মোবাইল নম্বর'} hint={gift || !whatsapp ? undefined : 'অর্ডারের আপডেট এই নম্বরের WhatsApp-এ পাঠানো হবে।'} error={errors.phone}>
                  <input {...inputProps('phone')} type="tel" inputMode="tel" autoComplete={gift ? 'off' : 'tel'} enterKeyHint="next" placeholder="01XXXXXXXXX" onChange={(e) => setField('phone', cleanPhone(e.target.value))} />
                </Field>
              </div>
            </section>

            <section className="bk-co-form" aria-labelledby="co-step-2">
              <h2 id="co-step-2" className="bk-step"><i>২</i>ডেলিভারি</h2>
              {!gift && homes.length > 1 && (
                <fieldset className="bk-homes">
                  <legend>সংরক্ষিত ঠিকানা থেকে বেছে নিন</legend>
                  {homes.map((h) => (
                    <button key={h.text} type="button" aria-pressed={formData.address === h.text} onClick={() => { setFormData((d) => ({ ...d, address: h.text, name: h.name || d.name, phone: cleanPhone(h.phone || '') || d.phone })); setErrors(EMPTY); }}>{h.text}</button>
                  ))}
                </fieldset>
              )}
              <Field id="co-address" label="পুরো ঠিকানা" error={errors.address}>
                <textarea {...inputProps('address')} rows={3} maxLength={500} autoComplete={gift ? 'off' : 'street-address'} placeholder="বাসা, রোড, এলাকা, থানা, জেলা" onChange={(e) => setField('address', e.target.value)} />
              </Field>

              <fieldset className="bk-area">
                <legend>ডেলিভারি এলাকা</legend>
                {([['inside', 'ঢাকা সিটির ভেতরে'], ['outside', 'ঢাকা সিটির বাইরে']] as const).map(([area, label]) => (
                  <label key={area}>
                    <input type="radio" name="area" value={area} checked={deliveryLocation === area} onChange={() => setPickedArea(area)} />
                    <span><b>{label}</b><small>{DELIVERY_DAYS[area]}</small></span>
                    <em>{freeDelivery ? <><s>{taka(usualFees[area])}</s> ফ্রি</> : taka(fees[area])}</em>
                  </label>
                ))}
                <p role="status" className={areaCorrected ? 'is-corrected' : undefined}>
                  {place?.zone && freeDelivery && <>ঠিকানায় <b>{place.label}</b> আছে। এই বইগুলো একসাথে নেওয়ায় ডেলিভারি ফ্রি।</>}
                  {place?.zone && !freeDelivery && <>ঠিকানায় <b>{place.label}</b> আছে, তাই {place.zone === 'inside' ? 'ঢাকা সিটির ভেতরের' : 'ঢাকা সিটির বাইরের'} ডেলিভারি চার্জ {taka(deliveryFee)} {areaCorrected ? 'ঠিক করে দেওয়া হয়েছে' : 'ধরা হয়েছে'}। এলাকা ভুল হলে ঠিকানাটি ঠিক করুন।</>}
                </p>
              </fieldset>
              {smallOrder && (
                <p className="bk-small-order">আর {taka(Math.ceil(core.SMALL_ORDER.below - subtotal))} টাকার বই নিলে ডেলিভারি চার্জ মাত্র {taka(normalOutside)}। <Link href="/product-list" className="bk-link">আরও বই দেখুন</Link></p>
              )}

              {gift && (
                <>
                  <Field id="co-message" label="সঙ্গে একটি বার্তা (না দিলেও চলবে)" hint={`আরও ${bnNum(MESSAGE_MAX - formData.message.length)} অক্ষর লেখা যাবে`}>
                    <textarea {...inputProps('message')} rows={3} maxLength={MESSAGE_MAX} onChange={(e) => setField('message', e.target.value)} />
                  </Field>
                  <label className="bk-check"><input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} /><span><b>গিফট কভারে মুড়িয়ে দিন, আরও {taka(WRAP)}</b>বইগুলো সুন্দর গিফট কভারে মুড়িয়ে পাঠানো হবে।</span></label>
                </>
              )}

              <Field id="co-email" label="ইমেইল (না দিলেও চলবে)" error={errors.email}>
                <input {...inputProps('email')} type="email" autoComplete="email" onChange={(e) => setField('email', e.target.value)} />
              </Field>
              <Field id="co-note" label="অর্ডার সম্পর্কে কিছু জানাতে চান? (ঐচ্ছিক)">
                <textarea {...inputProps('note')} rows={2} maxLength={500} onChange={(e) => setField('note', e.target.value)} />
              </Field>
            </section>

            <section className="bk-co-form" aria-labelledby="co-step-3">
              <h2 id="co-step-3" className="bk-step"><i>৩</i>পেমেন্ট</h2>
              {gift ? (
                <p className="bk-cod"><IcCash size={24} /><span><b>অনলাইন পেমেন্ট</b>উপহারের টাকা বিকাশ, নগদ, রকেট বা কার্ডে এখনই দিতে হয়, যাতে তাঁর কাছে কেউ টাকা না চায়।</span></p>
              ) : onlineOn ? (
                <fieldset className="bk-area bk-pay">
                  <legend className="bk-sr">কীভাবে টাকা দেবেন?</legend>
                  <label>
                    <input type="radio" name="payment" value={COD} checked={!online} onChange={() => setPayment(COD)} />
                    <span><b>ক্যাশ অন ডেলিভারি</b><small>বই হাতে পেয়ে {taka(grandTotal)} দেবেন</small></span>
                  </label>
                  <label>
                    <input type="radio" name="payment" value={ONLINE_PAYMENT} checked={online} onChange={() => setPayment(ONLINE_PAYMENT)} />
                    <span>
                      <b>অনলাইন পেমেন্ট</b><small>বিকাশ, নগদ, রকেট বা কার্ডে এখনই {taka(grandTotal)} দিন</small>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/images/eps-pay-with.png" width={880} height={160} alt="EPS দিয়ে পেমেন্ট: Visa, Mastercard, American Express, bKash, Nagad ও Rocket" />
                    </span>
                  </label>
                </fieldset>
              ) : (
                <p className="bk-cod"><IcCash size={24} /><span><b>ক্যাশ অন ডেলিভারি</b>বই হাতে পেয়ে {taka(grandTotal)} দেবেন।</span></p>
              )}
            </section>
          </div>

          {/* Phones: the books come first and the total last (see shop.css). */}
          <aside className="bk-co-side" aria-label="অর্ডারের সারাংশ">
            <section className="bk-co-items" aria-label="আপনার বই">
              <h2>আপনার বই <small>{bnNum(itemCount)}টি</small></h2>
              <ul>
                {items.map((item) => (
                  <li key={item._id || item.product._id}>
                    <BookCover src={coverImage(item.product)} title={item.product.name} sizes="56px" decorative />
                    <div>
                      <b>{item.product.name}</b>
                      <small>{item.product.isPackage ? 'বইয়ের প্যাকেজ' : firstOf(item.product.author)?.name}</small>
                        <div className="bk-co-edit"><div className="bk-qty bk-qty--small">
                          <button type="button" onClick={() => (item.quantity > 1 ? oneLess(item.product, item.quantity) : askRemove(item.product, item.quantity))} aria-label={item.quantity > 1 ? `${item.product.name} একটি কমান` : `${item.product.name} বাদ দিন`}><IcMinus size={16} /></button>
                          <output aria-live="polite">{bnNum(item.quantity)}</output>
                          <button type="button" onClick={() => updateQuantity(item.product._id, item.quantity + 1)} aria-label={`${item.product.name} একটি বাড়ান`}><IcPlus size={16} /></button>
                        </div>
                        <button type="button" className="bk-remove" onClick={() => askRemove(item.product, item.quantity)} aria-label={`${item.product.name} সরান`}><IcTrash size={18} />সরান</button></div>
                    </div>
                    <em>{taka(sellingPrice(item.product) * item.quantity)}</em>
                  </li>
                ))}
              </ul>
              <GiftNote gift={notebook} />
            </section>

            <section className="bk-co-total" aria-label="মোট হিসাব">
              <h2>মোট হিসাব</h2>
              <dl>
                <div><dt>বইয়ের দাম</dt><dd>{taka(subtotal)}</dd></div>
                <div><dt>ডেলিভারি, {deliveryLocation === 'inside' ? 'ঢাকার ভেতরে' : 'ঢাকার বাইরে'}</dt><dd>{freeDelivery ? <><s>{taka(usualFees[deliveryLocation])}</s> ফ্রি</> : taka(deliveryFee)}</dd></div>
                {wrapping > 0 && <div><dt>গিফট কভার</dt><dd>{taka(wrapping)}</dd></div>}
                <div><dt>ডেলিভারির সময়</dt><dd>{DELIVERY_DAYS[deliveryLocation]}</dd></div>
                <div><dt>মোট দেবেন</dt><dd>{taka(grandTotal)}</dd></div>
              </dl>
              {saved > 0 && <p className="bk-saved"><IcCheck size={18} />ছাড়ে {taka(saved)} বেঁচেছে</p>}
              {/* Stays at the bottom edge on phones, sits in this box on larger screens. */}
              <div className="bk-paybar">
                <p>{taka(grandTotal)}<small>ডেলিভারিসহ মোট</small></p>
                <button type="submit" disabled={loading} className="bk-btn bk-btn--go">
                  {loading ? <><span className="bk-spin" />{online ? 'পেমেন্ট পেজ খুলছে' : 'অর্ডার যাচ্ছে'}</> : online ? 'পেমেন্ট করুন' : 'অর্ডার নিশ্চিত করুন'}
                </button>
              </div>
              <p className="bk-co-note">{online ? <><IcCheck size={18} />EPS-এর পেমেন্ট পেজে নিয়ে যাওয়া হবে</> : <><IcCash size={18} />এখন কোনো টাকা দিতে হবে না। বই হাতে পেয়ে দেবেন।</>}</p>
            </section>
          </aside>
        </form>
      </main>
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />

      <Footer />
    </div>
  );
}

export default function CheckoutPage() {
  return <Suspense><Checkout /></Suspense>;
}
