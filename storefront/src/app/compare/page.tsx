import { redirect } from 'next/navigation';

/** The old site had an unfinished compare page; its address leads to the book list. */
export default function ComparePage() { redirect('/product-list'); }
