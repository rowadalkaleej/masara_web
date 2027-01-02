import { westernNumber } from '@shared';

/** What a score cell holds after typing: a mark, absent, exempt or nothing. */
export interface CellValue {
  mark: number | null;
  isAbsent: boolean;
  isExempt: boolean;
}

const ABSENT = new Set(['a', 'غ', 'abs', 'غائب']);
const EXEMPT = new Set(['e', 'م', 'ex', 'معفى']);

/** Reads a typed cell: a number (Arabic-Indic digits too), "غ"/"a" for absent, "م"/"e" for exempt, blank for none. */
export function parseCell(text: string): CellValue | 'invalid' {
  const t = text.trim().toLowerCase();
  if (!t) return { mark: null, isAbsent: false, isExempt: false };
  if (ABSENT.has(t)) return { mark: null, isAbsent: true, isExempt: false };
  if (EXEMPT.has(t)) return { mark: null, isAbsent: false, isExempt: true };
  const western = westernNumber(t);
  if (!/^\d+(\.\d{1,2})?$/.test(western)) return 'invalid';
  return { mark: Number(western), isAbsent: false, isExempt: false };
}

/** The text a cell shows for its value, in the active language. */
export function formatCell(v: CellValue, lang: string): string {
  if (v.isAbsent) return lang === 'ar' ? 'غ' : 'A';
  if (v.isExempt) return lang === 'ar' ? 'م' : 'E';
  return v.mark === null ? '' : String(v.mark);
}

export const isSameValue = (a: CellValue, b: CellValue): boolean =>
  a.mark === b.mark && a.isAbsent === b.isAbsent && a.isExempt === b.isExempt;

/** A mark is within the component's bounds (0…max). */
export function inBounds(v: CellValue, max: number): boolean {
  return v.mark === null || (v.mark >= 0 && v.mark <= max);
}

/**
 * The cell to focus after a key in a rows × cols grid, or null to leave the key alone. Enter and ArrowDown go down,
 * ArrowUp goes up; ArrowLeft/ArrowRight follow the reading direction (in RTL, ArrowLeft goes to the next column).
 */
export function nextCell(
  row: number,
  col: number,
  key: string,
  dir: 'rtl' | 'ltr',
  rows: number,
  cols: number,
): { row: number; col: number } | null {
  const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  switch (key) {
    case 'Enter':
    case 'ArrowDown':
      return row + 1 < rows ? { row: row + 1, col } : null;
    case 'ArrowUp':
      return row > 0 ? { row: row - 1, col } : null;
    case forward:
      return col + 1 < cols ? { row, col: col + 1 } : null;
    case back:
      return col > 0 ? { row, col: col - 1 } : null;
    default:
      return null;
  }
}
