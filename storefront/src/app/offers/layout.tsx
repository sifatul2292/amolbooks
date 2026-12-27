import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({ title: 'মেগা অফারের বই', path: '/offers', description: 'আমল বুকস প্রকাশনীর ইসলামিক বইয়ে চলমান ছাড় ও অফার। সবচেয়ে বেশি টাকা ছাড়ের বইগুলো আগে দেখুন, সারাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন।' });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
