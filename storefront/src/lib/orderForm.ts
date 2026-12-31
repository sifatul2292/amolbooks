import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { cleanPhone } from '@/lib/delivery';

/**
 * Some browsers fill in a form by themselves without telling the page that the text changed. React then
 * still thinks the boxes are empty: it empties them at the next redraw and the order is refused. So what
 * is really in the boxes is read again and again, before every redraw and before an order is checked.
 *
 * The boxes have the ids `<prefix>-<name>`. `catchUp` is true when it found text the page did not know.
 */
export function useFilledBoxes<Name extends string>(prefix: string, values: Record<Name, string>, set: (name: Name, value: string) => void) {
  /** What the page last wrote into the boxes. */
  const written = useRef({ values, set });
  const unknownText = useCallback((): [Name, string][] => {
    if (typeof document === 'undefined') return [];
    return (Object.keys(written.current.values) as Name[]).flatMap((name): [Name, string][] => {
      const box = document.getElementById(`${prefix}-${name}`) as HTMLInputElement | HTMLTextAreaElement | null;
      if (!box) return [];
      const value = /phone/i.test(name) ? cleanPhone(box.value) : box.value;
      return value === written.current.values[name] ? [] : [[name, value]];
    });
  }, [prefix]);

  // This redraw is about to write the page's own text over the boxes: look first, put it back after.
  const saved = unknownText();
  useLayoutEffect(() => {
    written.current = { values, set };
    saved.forEach(([name, value]) => { if (values[name] !== value) set(name, value); });
  });

  const catchUp = useCallback((): boolean => {
    const found = unknownText();
    found.forEach(([name, value]) => written.current.set(name, value));
    return found.length > 0;
  }, [unknownText]);

  useEffect(() => {
    catchUp();
    // On the window, so that this runs before React looks at the same event.
    const events = ['input', 'change', 'focusout'] as const;
    events.forEach((type) => window.addEventListener(type, catchUp, true));
    const timer = window.setInterval(catchUp, 400); // some browsers fill the boxes without any event
    return () => {
      events.forEach((type) => window.removeEventListener(type, catchUp, true));
      window.clearInterval(timer);
    };
  }, [catchUp]);

  return catchUp;
}

/** "Next" on a phone's keyboard goes to the next box. By itself it would send the half-filled order. */
export const nextBox = (e: KeyboardEvent<HTMLFormElement>) => {
  const box = e.target as HTMLInputElement;
  const typed = 'input:not([type=radio]):not([type=checkbox]), textarea';
  if (e.key !== 'Enter' || e.nativeEvent.isComposing || box.tagName !== 'INPUT' || !box.matches(typed)) return;
  e.preventDefault();
  const boxes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(typed));
  const next = boxes[boxes.indexOf(box) + 1];
  if (next) next.focus(); else box.blur();
};

/** Puts the cursor in a box and the box in the middle of the screen, also when the cursor was already there. */
export const showBox = (id: string) => {
  const box = document.getElementById(id);
  box?.focus();
  box?.closest('.bk-field')?.scrollIntoView({ block: 'center' });
};
