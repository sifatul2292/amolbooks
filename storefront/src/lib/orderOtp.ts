// A cash order just placed can be confirmed with a code sent to its number, so that nobody has to
// call. The order and its Purchase event are already in; this step can always be passed by.
import api from '@/lib/api';

const key = (id: string) => `ab_otp_passed_${id}`;
const said = (err: unknown): string => {
  const text = (err as { response?: { data?: { message?: unknown } } }).response?.data?.message;
  return typeof text === 'string' && /[\u0980-\u09FF]/.test(text) ? text : 'কাজটি করা গেল না। আবার চেষ্টা করুন।';
};

/** Sends the code. null: no code for this order, go on to the thank-you page. Otherwise the wait before another one. */
export const askOtp = async (id: string): Promise<number | null> => {
  try {
    if (sessionStorage.getItem(key(id))) return null;
  } catch { /* storage blocked */ }
  try {
    const { data } = (await api.post(`/order-otp/${id}/send`, {})).data;
    return data?.needed ? data.retryAfter ?? 60 : null;
  } catch { return null; }
};
export const askAgain = async (id: string): Promise<number> => {
  try { return (await api.post(`/order-otp/${id}/send`, { again: true })).data?.data?.retryAfter ?? 60; }
  catch (err) { throw new Error(said(err)); }
};
export const confirmOtp = async (id: string, code: string): Promise<void> => {
  try { await api.post(`/order-otp/${id}/verify`, { code }); }
  catch (err) { throw new Error(said(err)); }
};
/** Passed by without a code: a reload of the page does not ask again. */
export const passOtp = (id: string): void => {
  // The order's WhatsApp message waits for this step.
  api.post(`/order-otp/${id}/skip`, {}).catch(() => {});
  try { sessionStorage.setItem(key(id), '1'); } catch { /* storage blocked */ }
};
