import { DefinitionListItem } from '@shared';

/** The oldest age a range can end at, in months. */
export const LAST_MONTH = 1200;

/** Ages in months. The end is not included. */
export interface Ages {
  start: number;
  end: number;
}

/** An Age range with its ages. */
export interface Span extends Ages {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  isReviewed: boolean;
}

/** What other ages for a range do to the other ranges. */
export interface Move {
  /** Why they cannot be saved (translation key), with the range in the way. */
  error?: string;
  other?: Span;
  /** The range that touched the old end: it will start at the new one. */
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

/**
 * The ages from birth to the end of the last active range that no active range covers. The ranges come from the youngest,
 * and active ones do not overlap.
 */
export function gapsOf(spans: readonly Span[]): Ages[] {
  const gaps: Ages[] = [];
  let reached = 0;
  for (const { start, end } of spans.filter((r) => r.isActive)) {
    if (start > reached) gaps.push({ start: reached, end: start });
    reached = end;
  }
  return gaps;
}

/**
 * Checks other ages for an active range as the API will. `before` has its ages until now, and is null for a new range.
 * When the end moves, the range that touched it follows, as long as something is left of it.
 */
export function moveTo(others: readonly Span[], before: Ages | null, after: Ages): Move {
  if (after.end <= after.start) return { error: 'catalog.ageRanges.endBeforeStart' };
  const active = others.filter((r) => r.isActive);
  const next =
    before && after.end !== before.end
      ? active.find((r) => r.start === before.end && r.end > after.end)
      : undefined;
  // The two still touch, so together they are one span.
  const end = next?.end ?? after.end;
  const other = active.find((r) => r !== next && r.start < end && r.end > after.start);
  return other ? { error: 'catalog.errors.age_ranges.overlap', other } : { next };
}
