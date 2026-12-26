import { Translate, ageInWords, listText, localName } from '@shared';
import { LinkedAgeRange } from '../data-access/catalog.api';

/** An age in months as people say it: "birth", "8 months", "2 years and 6 months". */
export function ageText(months: number, lang: string, t: Translate): string {
  return ageInWords(months, lang, t('catalog.ageRanges.birth'));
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
  return listText(
    ranges.map((r) => {
      const name = localName(lang, r.nameAr, r.nameEn);
      return r.isActive ? name : `${name} (${t('status.inactive')})`;
    }),
    lang,
  );
}
