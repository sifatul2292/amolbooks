import { ORDER_STEPS, statusOf } from '@/lib/orderStatus';

/** Ordered, confirmed, on the way, arrived. Nothing for a cancelled or returned order. */
export default function OrderSteps({ status }: { status?: number }) {
  const step = statusOf(status).step;
  if (step === undefined) return null;
  return (
    <ol className="bk-steps" aria-label="অর্ডার কত দূর">
      {ORDER_STEPS.map((name, i) => <li key={name} className={i <= step ? 'is-on' : undefined} aria-current={i === step ? 'step' : undefined}>{name}</li>)}
    </ol>
  );
}
