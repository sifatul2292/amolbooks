import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({ title: 'আমল বুকসের সাথে যোগাযোগ', path: '/contact-us', description: 'অর্ডার, ডেলিভারি বা বই নিয়ে যেকোনো প্রশ্নে আমল বুকসের সাথে ফোন, WhatsApp বা মেসেজে যোগাযোগ করুন।' });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
