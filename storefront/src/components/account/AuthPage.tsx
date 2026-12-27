import type { ReactNode } from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';

export default function AuthPage({ children }: { children: ReactNode }) {
  return <div className="bk bk-co"><Header /><main className="bk-wrap bk-auth">{children}</main><Footer /></div>;
}
