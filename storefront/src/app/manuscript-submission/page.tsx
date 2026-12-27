import PageShell from '@/components/shop/PageShell';
import { pageMeta } from '@/lib/seo';
import ManuscriptForm from './ManuscriptForm';

export const metadata = pageMeta({ title: 'পাণ্ডুলিপি জমা দিন', path: '/manuscript-submission', description: 'আপনার লেখা ইসলামিক বইয়ের পাণ্ডুলিপি আমল বুকসে জমা দিন। আমাদের সম্পাদকেরা পড়ে আপনার সাথে যোগাযোগ করবেন।' });

export default function ManuscriptPage() {
  return <PageShell title="পাণ্ডুলিপি জমা দিন" note="লেখাটির পরিচয় আর ফাইল বা লিংক দিন।"><ManuscriptForm /></PageShell>;
}
