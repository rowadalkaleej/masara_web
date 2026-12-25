import { DefinitionListItem } from '@shared';

/** The oldest age a range can end at. */
export const LAST_MONTH = 1200;

/** An Age range on the ruler. The end is not included. */
export interface Span {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  isReviewed: boolean;
  start: number;
  end: number;
}

/** A part of the ruler: a range, or the ages that no range covers. */
export interface Segment {
  start: number;
  end: number;
  range: Span | null;
}

/** Another end for a range, and what it does to the others. */
export interface Move {
  end: number;
  /** Why it cannot be saved (translation key), with the range in the way. */
  error?: string;
  other?: Span;
  /** The range that touched the old end: it now starts at the new one. */
  next?: Span;
}

/** The ranges from the youngest. */
export function toSpans(items: readonly DefinitionListItem[]): Span[] {
  return items
    .map(({ id, code, nameAr, nameEn, isActive, isReviewed, attributes }) => ({
      id,
      code,
      nameAr,
      nameEn,
      isActive,
      isReviewed,
      start: Number(attributes['startMonths']),
      end: Number(attributes['endMonths']),
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

/** The ruler from birth to the end of the last range. The ranges come from the youngest and do not overlap. */
export function segmentsOf(spans: readonly Span[]): Segment[] {
  const segments: Segment[] = [];
  let reached = 0;
  for (const range of spans) {
    if (range.start > reached) {
      segments.push({ start: reached, end: range.start, range: null });
    }
    segments.push({ start: range.start, end: range.end, range });
    reached = range.end;
  }
  return segments;
}

/** Checks another end for one of the active ranges as the API will. */
export function moveEnd(active: readonly Span[], range: Span, end: number | null): Move {
  if (end === null || !Number.isInteger(end) || end < 0 || end > LAST_MONTH) {
    return { end: range.end, error: 'validation.out_of_range' };
  }
  if (end <= range.start) {
    return { end, error: 'catalog.ageRanges.endBeforeStart' };
  }
  const others = active.filter((r) => r.id !== range.id);
  const next = end === range.end ? undefined : others.find((r) => r.start === range.end);
  if (next && end >= next.end) {
    return { end, error: 'catalog.errors.age_ranges.overlap', other: next };
  }
  const other = others.find((r) => r !== next && r.start < end && r.end > range.start);
  return other ? { end, error: 'catalog.errors.age_ranges.overlap', other } : { end, next };
}

/** The active ranges as they will be once the move is saved. */
export function afterMove(active: readonly Span[], range: Span, move: Move): readonly Span[] {
  if (move.error) return active;
  return active.map((r) =>
    r.id === range.id
      ? { ...r, end: move.end }
      : r.id === move.next?.id
        ? { ...r, start: move.end }
        : r,
  );
}
