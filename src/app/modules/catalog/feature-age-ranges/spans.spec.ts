import { Span, gapsOf, moveTo } from './spans';

const span = (id: string, start: number, end: number, isActive = true): Span => ({
  id,
  code: id.toUpperCase(),
  nameAr: `${id} ar`,
  nameEn: `${id} en`,
  isActive,
  isReviewed: true,
  start,
  end,
});

const infants = span('a', 0, 36);
const children = span('b', 36, 72);
const old = span('d', 72, 144, false);
const teens = span('c', 144, 216);
const all = [infants, children, old, teens];
const without = (range: Span) => all.filter((r) => r !== range);
const OVERLAP = 'catalog.errors.age_ranges.overlap';

describe('the ages of the Age ranges', () => {
  it('have gaps from birth to the last range, which an inactive range does not close', () => {
    expect(gapsOf(all)).toEqual([{ start: 72, end: 144 }]);
    expect(gapsOf([children])).toEqual([{ start: 0, end: 36 }]);
    expect(gapsOf([])).toEqual([]);
  });

  it.each([24, 48])('take the range that touches the end along to %i', (end) => {
    expect(moveTo(without(infants), infants, { start: 0, end })).toEqual({ next: children });
  });

  it('take no range along over a gap, nor when only the start moves', () => {
    expect(moveTo(without(children), children, { start: 36, end: 144 })).toEqual({});
    expect(moveTo(without(infants), infants, { start: 6, end: 36 })).toEqual({});
  });

  it.each([
    ['an end that swallows the next range', infants, { start: 0, end: 72 }, children],
    ['an end in a range after a gap', children, { start: 36, end: 145 }, teens],
    ['a start in the range before', children, { start: 35, end: 72 }, infants],
    ['a new range in the ages of another one', null, { start: 40, end: 50 }, children],
  ])('refuse %s, and name it', (_, range, after, other) => {
    const others = range ? without(range) : all;
    expect(moveTo(others, range, after)).toEqual({ error: OVERLAP, other });
  });

  it('refuse ages whose next range would grow over another one', () => {
    const toddlers = span('t', 20, 36);
    const older = span('o', 72, 144);
    expect(moveTo([toddlers, older], children, { start: 0, end: 10 })).toEqual({
      error: OVERLAP,
      other: toddlers,
    });
  });

  it('refuse an end that is not after the start', () => {
    expect(moveTo(without(children), children, { start: 36, end: 36 })).toEqual({
      error: 'catalog.ageRanges.endBeforeStart',
    });
  });
});
