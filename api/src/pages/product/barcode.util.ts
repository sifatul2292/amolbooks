// Book barcodes from a scanner or typed by hand (Stock page).

// 8 to 14 digits; an ISBN-13 on most books. Dashes and spaces are how ISBNs are printed,
// Bengali digits are what a Bangla keyboard setting makes of a scan.
export function barcodeDigits(value: any): string | undefined {
  const digits = String(value ?? '')
    .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/[-\s]/g, '');
  return /^\d{8,14}$/.test(digits) ? digits : undefined;
}

export function isIsbn13(digits: string): boolean {
  return /^97[89]\d{10}$/.test(digits) &&
    [...digits].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

// The ISBN box keeps the text as staff typed it: with dashes, or several ISBNs of a set.
export function isbnPattern(digits: string): RegExp {
  return new RegExp('(^|\\D)' + digits.split('').join('[-\\s]*') + '(\\D|$)');
}

export const barcodeFilter = (digits: string): any[] => [{ barcodes: digits }, { isbn: isbnPattern(digits) }];
