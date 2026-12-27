import BookCover from './BookCover';

/** The letter that stands in for a missing portrait, without titles such as ড. or শাইখ. */
const initial = (name: string) => [...name.replace(/^((ড|ডা|প্রফেসর|শাইখ|মুফতি|মাওলানা|ইমাম|আল্লামা|উস্তায|উস্তাদ|উস্তাদা)\.?\s+)+/, '')][0];

/** An author's portrait or a publisher's logo in a circle. Never a book cover: without a picture it is the first letter of the name. */
export default function Face({ kind, name, image, sizes }: { kind: 'author' | 'publisher'; name: string; image?: string | null; sizes: string }) {
  // A publisher's editorial team has a logo for a portrait.
  const logo = kind === 'publisher' || /(টিম|টীম)$/.test(name.trim());
  return (
    <span className={`bk-face${logo ? ' is-logo' : ''}`}>
      {image ? <BookCover src={image} title={initial(name)} sizes={sizes} decorative /> : <b aria-hidden="true">{initial(name)}</b>}
    </span>
  );
}
