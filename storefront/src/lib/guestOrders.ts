// Orders placed without an account: the phone number is proved with a code, then a short
// session shows and cancels that number's orders.
import { API_BASE } from '@/lib/seo';

export interface GuestSession { token: string; expiresAt: string; phoneNo: string }
export interface GuestOrder {
  _id: string;
  orderId: string;
  createdAt: string;
  orderStatus: number;
  paymentStatus?: string;
  grandTotal: number;
  deliveryCharge: number;
  items: { name: string; quantity: number }[];
  canCancel: boolean;
  refundReviewRequired: boolean;
}

const KEY = 'ab_guest_orders';
export const savedSession = (): GuestSession | null => {
  try {
    const s: GuestSession | null = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return s && Date.parse(s.expiresAt) > Date.now() ? s : null;
  } catch { return null; }
};
export const saveSession = (s: GuestSession | null): void => {
  try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
};

/** Errors carry words that can be shown as they are. */
export class GuestError extends Error { constructor(message: string, readonly status: number) { super(message); } }

async function call<T>(path: string, session?: GuestSession | null, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/guest-orders${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(session ? { Authorization: `Bearer ${session.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch { throw new GuestError('ইন্টারনেট সংযোগে সমস্যা হচ্ছে। আবার চেষ্টা করুন।', 0); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const said = typeof data.message === 'string' && /[\u0980-\u09ff]/.test(data.message) ? data.message : '';
    throw new GuestError(said || (res.status === 429 ? 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' : 'কাজটি করা গেল না। আবার চেষ্টা করুন।'), res.status);
  }
  return data;
}

export const requestCode = (phoneNo: string) => call<{ developmentCode?: string }>('/request-code', null, { phoneNo });
export const verifyCode = async (phoneNo: string, code: string) => (await call<{ data: GuestSession }>('/verify-code', null, { phoneNo, code })).data;
export const listGuestOrders = (s: GuestSession, cursor?: string | null) =>
  call<{ data: GuestOrder[]; nextCursor: string | null }>(cursor ? `?cursor=${encodeURIComponent(cursor)}` : '', s);
export const cancelGuestOrder = (s: GuestSession, id: string, reason: string) => call(`/${id}/cancel`, s, { reason });
export const endSession = (s: GuestSession) => call('/logout', s, {}).catch(() => {});
