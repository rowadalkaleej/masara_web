import { listText } from './list-text';

/** A number with its unit in words. `Intl` knows the Arabic forms of two, of a few and of many. */
export function unitText(
  value: number,
  unit: 'minute' | 'day' | 'month' | 'year',
  lang: string,
): string {
  return new Intl.NumberFormat(`${lang}-u-nu-latn`, {
    style: 'unit',
    unit,
    unitDisplay: 'long',
  }).format(value);
}

/** An age in months as people say it: "8 months", "2 years and 6 months". `newborn` is what to say for none. */
export function ageInWords(months: number, lang: string, newborn: string): string {
  if (months === 0) return newborn;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [
    ...(years ? [unitText(years, 'year', lang)] : []),
    ...(rest ? [unitText(rest, 'month', lang)] : []),
  ];
  return listText(parts, lang);
}
