import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import LandingBody from './LandingBody';
import { getBooksBySlugs } from '@/lib/bookIndex';
import JsonLd from '@/components/common/JsonLd';
import { landingJsonLd, landingSlugs, type Landing } from '@/lib/landings';

export default async function LandingPage({ landing }: { landing: Landing }) {
  const products = await getBooksBySlugs(landingSlugs(landing));
  return (
    <div className="bk bk-land">
      <JsonLd data={landingJsonLd(landing, products)} />
      <Header />
      <LandingBody landing={landing} products={products} />
      <Footer />
    </div>
  );
}
