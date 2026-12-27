import type { ReactNode } from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';

/** Header, one titled column and footer: the frame of every simple page. */
export default function PageShell({ title, note, calm, children }: { title: string; note?: ReactNode; /** Quiet cards, as in the book lists. */ calm?: boolean; children: ReactNode }) {
  return (
    <div className="bk">
      <Header />
      <main className={`bk-wrap bk-page${calm ? ' bk-calm' : ''}`}>
        <h1>{title}</h1>
        {note && <p className="bk-muted bk-page-note">{note}</p>}
        {children}
      </main>
      <Footer />
    </div>
  );
}
