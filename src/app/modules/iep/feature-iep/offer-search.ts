import { IepEntry, OfferedObjective } from '../data-access/models';
import { OfferedService } from '../data-access/service-models';

/** Without the marks and the letter forms that people leave out when they type Arabic. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

type Words = readonly (string | null | undefined)[];

const names = (entry: IepEntry | null) => [entry?.nameAr, entry?.nameEn];

/** The texts of an objective that are searched, in both languages. */
export const objectiveWords = (o: OfferedObjective): Words => [
  ...[o.performance, o.condition, o.criterion].flatMap((t) => [t.ar, t.en]),
  o.code,
  ...names(o.domain),
  ...names(o.subject),
  ...o.sourceDiagnoses.flatMap(names),
];

export const serviceWords = (s: OfferedService): Words => [...names(s), s.code];

/** Whether every word that was typed is in the texts. */
export function hasWords(texts: Words, term: string): boolean {
  const text = plain(texts.filter(Boolean).join('\n'));
  return plain(term)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
