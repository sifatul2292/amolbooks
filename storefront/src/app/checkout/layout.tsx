import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'চেকআউট | Amolbooks',
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
