// Online payment through EPS (bKash, Nagad, Rocket, cards). The server decides whether it
// is switched on, what an order costs and whether it was paid; these are only the calls.
import api from '@/lib/api';

export const ONLINE_PAYMENT = 'online_payment';
export type PayState = 'paid' | 'pending' | 'failed' | 'cancelled' | 'init_failed' | 'review';

export interface PaymentStatus {
  orderId: string;
  paymentType: string;
  paymentStatus: string;
  paymentGatewayStatus: string | null;
  amount?: number;
  paidAmount?: number | null;
  paidWith?: string | null;
}

export const isOrderId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);

export const onlinePaymentOn = (): Promise<boolean> =>
  api.get('/payment/eps/config').then((res) => res.data?.data?.enabled === true).catch(() => false);

export const getPaymentStatus = async (id: string): Promise<PaymentStatus> =>
  (await api.get(`/payment/eps/status/${id}`)).data.data;

const go = (url: unknown) => {
  if (typeof url !== 'string' || !/^(https?:\/\/|\/)/i.test(url)) throw new Error('No payment page');
  window.location.assign(url);
};

/** Opens the payment page of an order that was just saved: the API wants its number and its phone. */
export async function openPayment(orderNumber: string, phone: string): Promise<void> {
  const { data } = await api.post('/payment/init-ssl', { tran_id: orderNumber, cus_phone: phone });
  go(data?.data?.GatewayPageURL);
}

/** Pays an earlier, still unpaid order (known by its id). */
export async function retryPayment(id: string): Promise<void> {
  const { data } = await api.post(`/payment/eps/retry/${id}`, {});
  go(data?.data?.GatewayPageURL || data?.data?.redirectUrl);
}

export function payStateOf(status: PaymentStatus): PayState {
  if (status.paymentStatus === 'paid') return 'paid';
  const gateway = status.paymentGatewayStatus;
  if (gateway === 'initiated') return 'pending';
  return gateway && ['pending', 'failed', 'cancelled', 'init_failed', 'review'].includes(gateway) ? gateway as PayState : 'failed';
}

export const paymentPage = (id: string, state: PayState): string => `/payment/fail?order=${id}&state=${state}`;

// An order saved but not yet paid. Going back and pressing "pay" again pays that order
// and does not place a second one.
const WAITING = 'ab_unpaid_order';
export const rememberPending = (id: string, order: string): void => {
  try { sessionStorage.setItem(WAITING, JSON.stringify({ id, order, at: Date.now() })); } catch { /* storage blocked */ }
};
export const pendingOrder = (order: string): string => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(WAITING) || 'null');
    return saved?.order === order && Date.now() - saved.at < 3600000 && isOrderId(saved.id) ? saved.id : '';
  } catch { return ''; }
};
export const forgetPending = (): void => { try { sessionStorage.removeItem(WAITING); } catch { /* storage blocked */ } };
