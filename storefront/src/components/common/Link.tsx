'use client';

import { useState, type ComponentProps } from 'react';
import NextLink from 'next/link';

/**
 * Next's link, which loads the page behind it early only when somebody points at it or touches it.
 * Left alone it does so for every link on the screen: over 200 requests for one look at the homepage,
 * on a server with two processors that also runs the APIs.
 */
export default function Link({ prefetch, onMouseEnter, onTouchStart, onFocus, ...rest }: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  return (
    <NextLink
      {...rest}
      prefetch={prefetch ?? (near ? null : false)}
      onMouseEnter={(e) => { setNear(true); onMouseEnter?.(e); }}
      onTouchStart={(e) => { setNear(true); onTouchStart?.(e); }}
      onFocus={(e) => { setNear(true); onFocus?.(e); }}
    />
  );
}
