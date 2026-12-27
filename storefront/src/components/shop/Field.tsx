import type { ReactNode } from 'react';

/** Label, input and one line of help or error below it. */
export default function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className={`bk-field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <p role="alert" id={`${id}-note`}>{error}</p> : hint && <p id={`${id}-note`}>{hint}</p>}
    </div>
  );
}
