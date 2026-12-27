/** The payment company sends shoppers of a collection back to its page, with the order in the address. */
export const returnedPayment = (sp: Record<string, string | string[] | undefined>): string | null => {
  const { order, payment } = sp;
  if (typeof order !== 'string' || !/^[a-f0-9]{24}$/i.test(order) || typeof payment !== 'string') return null;
  return payment === 'paid' ? `/checkout/order-success/${order}?payment=paid` : `/payment/fail?order=${order}&state=${encodeURIComponent(payment)}`;
};
