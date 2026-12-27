'use client';

import { useState, type InputHTMLAttributes } from 'react';

export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <span className="bk-password">
      <input {...props} type={shown ? 'text' : 'password'} />
      <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown}>{shown ? 'লুকান' : 'দেখান'}</button>
    </span>
  );
}
