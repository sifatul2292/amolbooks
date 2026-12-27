// Shoppers sign in with a mobile number or an email address; both are the "username".
import { cleanPhone, isMobile } from '@/lib/delivery';

export const isEmail = (text: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** A clean mobile number or email, or '' when it is neither. */
export const usernameOf = (text: string): string => {
  if (text.includes('@')) return isEmail(text) ? text.trim() : '';
  const phone = cleanPhone(text);
  return isMobile(phone) ? phone : '';
};

export const goodPassword = (p: string): boolean => p.length >= 5 && p.length <= 20;

/** Where to go after signing in. Only a path on this site. */
export const nextPath = (): string => {
  const next = new URLSearchParams(window.location.search).get('next') || '';
  return /^\/(?![/\\])/.test(next) ? next : '/account';
};
