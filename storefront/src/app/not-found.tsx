import Link from '@/components/common/Link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { IcSearch } from '@/components/shop/icons';

export const metadata = { title: 'পাতাটি পাওয়া যায়নি | Amolbooks' };

export default function NotFound() {
  return (
    <div className="bk">
      <Header />
      <main className="bk-wrap bk-empty">
        <IcSearch size={34} />
        <h1>পাতাটি পাওয়া যায়নি</h1>
        <p className="bk-muted">ঠিকানাটি বদলে গেছে বা ভুল হয়েছে। ওপরের ঘরে বইয়ের নাম লিখে খুঁজতে পারেন।</p>
        <Link href="/product-list" className="bk-btn bk-btn--go">সব বই দেখুন</Link>
      </main>
      <Footer />
    </div>
  );
}
