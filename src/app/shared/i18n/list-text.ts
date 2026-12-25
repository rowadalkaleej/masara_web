/** Several texts as one, joined as the language joins them: "a, b, and c". */
export function listText(texts: readonly string[], language: string): string {
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(texts);
}
