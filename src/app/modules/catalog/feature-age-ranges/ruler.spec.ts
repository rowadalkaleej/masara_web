import { Span, afterMove, moveEnd, segmentsOf } from './ruler';

const span = (id: string, start: number, end: number): Span => ({
  id,
  code: id.toUpperCase(),
  nameAr: `${id} ar`,
  nameEn: `${id} en`,
  isActive: true,
  isReviewed: true,
  start,
  end,
});

const infants = span('a', 0, 36);
const children = span('b', 36, 72);
const teens = span('c', 144, 216);
const all = [infants, children, teens];
const drawn = (spans: readonly Span[]) =>
  segmentsOf(spans).map((s) => `${s.range?.id ?? '-'} ${s.start}-${s.end}`);

describe('the ruler of the Age ranges', () => {
  it('goes from birth to the last age, with the ages no range covers', () => {
    expect(drawn(all)).toEqual(['a 0-36', 'b 36-72', '- 72-144', 'c 144-216']);
    expect(drawn([children])).toEqual(['- 0-36', 'b 36-72']);
    expect(drawn([])).toEqual([]);
  });

  it.each([24, 48])('moves the start of the range that touches the end to %i', (end) => {
    const move = moveEnd(all, infants, end);
    expect(move).toEqual({ end, next: children });
    expect(drawn(afterMove(all, infants, move)).slice(0, 2)).toEqual([`a 0-${end}`, `b ${end}-72`]);
  });

  it('moves no other range over a gap', () => {
    const move = moveEnd(all, children, 144);
    expect(move).toEqual({ end: 144, next: undefined });
    expect(drawn(afterMove(all, children, move))).toEqual(['a 0-36', 'b 36-144', 'c 144-216']);
  });

  it.each([
    ['swallows the next range', infants, 72, children],
    ['reaches into a range after a gap', children, 145, teens],
  ])('refuses an end that %s, and names it', (_, range, end, other) => {
    const move = moveEnd(all, range, end);
    expect(move).toEqual({ end, error: 'catalog.errors.age_ranges.overlap', other });
    expect(afterMove(all, range, move)).toBe(all);
  });

  it.each([
    [36, 'catalog.ageRanges.endBeforeStart'],
    [1201, 'validation.out_of_range'],
    [40.5, 'validation.out_of_range'],
    [null, 'validation.out_of_range'],
  ])('refuses an end of %s', (end, error) => {
    expect(moveEnd(all, children, end).error).toBe(error);
  });
});
