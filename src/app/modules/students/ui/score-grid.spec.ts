import { formatCell, inBounds, nextCell, parseCell } from './score-grid';

describe('score grid', () => {
  it('reads marks, absent and exempt in both languages', () => {
    expect(parseCell('17.5')).toEqual({ mark: 17.5, isAbsent: false, isExempt: false });
    expect(parseCell('١٨')).toEqual({ mark: 18, isAbsent: false, isExempt: false });
    expect(parseCell('غ')).toEqual({ mark: null, isAbsent: true, isExempt: false });
    expect(parseCell('E')).toEqual({ mark: null, isAbsent: false, isExempt: true });
    expect(parseCell('')).toEqual({ mark: null, isAbsent: false, isExempt: false });
    expect(parseCell('12x')).toBe('invalid');
    expect(parseCell('1.234')).toBe('invalid');
  });

  it('formats a cell back', () => {
    expect(formatCell({ mark: null, isAbsent: true, isExempt: false }, 'ar')).toBe('غ');
    expect(formatCell({ mark: 9, isAbsent: false, isExempt: false }, 'en')).toBe('9');
  });

  it('checks the bounds', () => {
    expect(inBounds({ mark: 30, isAbsent: false, isExempt: false }, 30)).toBe(true);
    expect(inBounds({ mark: 31, isAbsent: false, isExempt: false }, 30)).toBe(false);
    expect(inBounds({ mark: null, isAbsent: true, isExempt: false }, 30)).toBe(true);
  });

  it('moves with Enter and the arrows, following the reading direction', () => {
    expect(nextCell(0, 0, 'Enter', 'rtl', 3, 2)).toEqual({ row: 1, col: 0 });
    expect(nextCell(2, 0, 'ArrowDown', 'rtl', 3, 2)).toBeNull();
    expect(nextCell(1, 0, 'ArrowUp', 'ltr', 3, 2)).toEqual({ row: 0, col: 0 });
    expect(nextCell(0, 0, 'ArrowLeft', 'rtl', 3, 2)).toEqual({ row: 0, col: 1 });
    expect(nextCell(0, 0, 'ArrowRight', 'ltr', 3, 2)).toEqual({ row: 0, col: 1 });
    expect(nextCell(0, 1, 'ArrowRight', 'rtl', 3, 2)).toEqual({ row: 0, col: 0 });
    expect(nextCell(0, 0, 'Tab', 'rtl', 3, 2)).toBeNull();
  });
});
