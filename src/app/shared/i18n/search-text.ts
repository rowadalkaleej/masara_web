/** Without the marks and the letter forms that people leave out when they type Arabic. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

/** Whether every word that was typed is in the texts. */
export function hasWords(texts: readonly (string | null | undefined)[], term: string): boolean {
  const text = plain(texts.filter(Boolean).join('\n'));
  return plain(term)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
