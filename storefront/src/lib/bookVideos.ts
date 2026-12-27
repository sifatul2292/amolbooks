// Short clips made for particular books, and where they are served from.
import { API_BASE } from '@/lib/seo';

interface Clip { file: string; title: string }
const CLIPS: Record<string, { folder: string; clips: Clip[] }> = {
  'the-story-of-muhammad': {
    folder: 'story-of-muhammad',
    clips: [{ file: 'book-preview', title: 'বইটি এক ঝলকে' }, { file: 'inside-the-book', title: 'বইয়ের ভেতরের পাতায়' }, { file: 'reading-preview', title: 'পড়ে দেখুন, জেনে নিন' }],
  },
  'islami-orthonity-o-uddokta-47': {
    folder: 'islami-orthonity-o-uddokta-47',
    clips: [{ file: 'cover-display.v2', title: 'বইটি এক ঝলকে' }, { file: 'inside-pages.v2', title: 'বইয়ের ভেতরের পাতায়' }, { file: 'reading-highlight.v2', title: 'পড়ুন, দাগিয়ে রাখুন' }],
  },
};

export const clipsFor = (slug: string): { src: string; poster: string; title: string }[] => {
  const set = CLIPS[slug];
  return (set?.clips ?? []).map((c) => {
    const base = `${API_BASE}/api/storefront-assets/${set.folder}/${c.file}`;
    return { src: `${base}.mp4`, poster: `${base}.jpg`, title: c.title };
  });
};
