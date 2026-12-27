/** Numbers come from the shop's OrderStatus list. */
export const ORDER_STATUS: Record<number, { label: string; tone: 'wait' | 'go' | 'done' | 'off'; step?: number }> = {
  0: { label: 'অপেক্ষমাণ', tone: 'wait', step: 0 },
  1: { label: 'অর্ডার পেয়েছি', tone: 'wait', step: 0 },
  2: { label: 'নিশ্চিত হয়েছে', tone: 'go', step: 1 },
  3: { label: 'প্যাকিং চলছে', tone: 'go', step: 1 },
  4: { label: 'পাঠানো হয়েছে', tone: 'go', step: 2 },
  5: { label: 'পৌঁছে গেছে', tone: 'done', step: 3 },
  6: { label: 'বাতিল', tone: 'off' },
  7: { label: 'টাকা ফেরত', tone: 'off' },
  8: { label: 'কুরিয়ারে আছে', tone: 'go', step: 2 },
  9: { label: 'ফেরত এসেছে', tone: 'off' },
  10: { label: 'আপাতত থেমে আছে', tone: 'wait', step: 0 },
};
export const ORDER_STEPS = ['অর্ডার', 'নিশ্চিত', 'পথে', 'পৌঁছেছে'];
export const statusOf = (n?: number) => ORDER_STATUS[n ?? 0] ?? ORDER_STATUS[1];

export const dayOf = (date?: string) => {
  const d = new Date(date || '');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' });
};
