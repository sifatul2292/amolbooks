// The four reading guides (/islamic-books and /guides/...). Their words live in guides.data.json;
// change `updatedAt` there only when the words change.
import data from './guides.data.json';

export interface Guide {
  path: string; title: string; description: string; intro: string[]; englishSummary?: string;
  sections: { heading: string; paragraphs: string[]; books: { slug: string; reason: string }[] }[];
  faqs: { question: string; answer: string }[];
}
export const GUIDES = data.guides as Guide[];
export const GUIDES_UPDATED = data.updatedAt;
export const GUIDES_EDITOR = data.editor;
