import { localName } from '@shared';
import { LinkedAgeRange } from '../data-access/catalog.api';

type Translate = (key: string, params?: Record<string, unknown>) => string;

/** A number with its unit in words. `Intl` knows the Arabic forms of two, of a few and of many. */
export function unitText(value: number, unit: 'day' | 'month' | 'year', lang: string): string {
  return new Intl.NumberFormat(`${lang}-u-nu-latn`, {
    style: 'unit',
    unit,
    unitDisplay: 'long',
  }).format(value);
}

/** Several texts as one: "a, b and c". */
export function listText(texts: readonly string[], lang: string): string {
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(texts);
}

/** An age in months as people say it: "birth", "8 months", "2 years and 6 months". */
export function ageText(months: number, lang: string, t: Translate): string {
  if (months === 0) return t('catalog.ageRanges.birth');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [
    ...(years ? [unitText(years, 'year', lang)] : []),
    ...(rest ? [unitText(rest, 'month', lang)] : []),
  ];
  return listText(parts, lang);
}

export function ageSpanText(start: number, end: number, lang: string, t: Translate): string {
  return t('catalog.ageRanges.span', {
    from: ageText(start, lang, t),
    to: ageText(end, lang, t),
  });
}

/** The Age ranges an entry fits by name, an inactive one marked, or "all ages". */
export function ageRangeNames(
  ranges: readonly Pick<LinkedAgeRange, 'nameAr' | 'nameEn' | 'isActive'>[] | undefined,
  lang: string,
  t: Translate,
): string {
  if (!ranges?.length) return t('catalog.ageRanges.allAges');
  return ranges
    .map((r) => {
      const name = localName(lang, r.nameAr, r.nameEn);
      return r.isActive ? name : `${name} (${t('status.inactive')})`;
    })
    .join('، ');
}
