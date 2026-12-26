import { IepEntry, OfferedObjective } from '../data-access/models';

/** Without the marks and the letter forms that people leave out when they type Arabic. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

/** Whether every word that was typed is in the texts of the objective, in either language. */
export function matchesOffer(o: OfferedObjective, term: string): boolean {
  const names = (entry: IepEntry | null) => [entry?.nameAr, entry?.nameEn];
  const text = plain(
    [
      ...[o.performance, o.condition, o.criterion].flatMap((t) => [t.ar, t.en]),
      o.code,
      ...names(o.domain),
      ...names(o.subject),
      ...o.sourceDiagnoses.flatMap(names),
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return plain(term)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
