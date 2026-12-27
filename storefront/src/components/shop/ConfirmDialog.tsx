'use client';

import { useEffect, useRef } from 'react';
import BookCover from './BookCover';

export interface Question {
  title: string;
  /** What it is about, for example the book's name. */
  subject?: string;
  image?: string;
  yes: string;
  onYes: () => void;
}

/** Asks Yes or No before something is removed. Esc, "না" and a press outside all mean No. */
export default function ConfirmDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (question && !box.current?.open) box.current?.showModal(); }, [question]);
  if (!question) return null;
  return (
    <dialog
      ref={box}
      className="bk-ask"
      aria-labelledby="bk-ask-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
    >
      <div>
        {question.image && <BookCover src={question.image} title="" sizes="64px" decorative />}
        <h2 id="bk-ask-title">{question.title}</h2>
        {question.subject && <p>{question.subject}</p>}
        <div className="bk-ask-go">
          <button type="button" className="bk-btn bk-btn--line" onClick={() => box.current?.close()} autoFocus>না</button>
          <button type="button" className="bk-btn bk-btn--stop" onClick={() => { question.onYes(); box.current?.close(); }}>{question.yes}</button>
        </div>
      </div>
    </dialog>
  );
}
