import { MeasurementType } from '../data-access/models';
import { ChartChange, ChartPoint, ObjectiveChartData } from '../data-access/progress-models';

/** Where everything of the chart of an objective stands, in pixels from its upper left corner. Time goes to the right. */

export const CHART_HEIGHT = 260;
/** Between two lines of the text at the end of a level. */
export const LINE_HEIGHT = 13;
/** Under the days. */
const BELOW = 24;
/** For the names at the end of the two levels. */
const AFTER = 72;
const LETTER = 7;
const DAY = 86_400_000;
/** The end of the scale. That of a quantity follows its numbers. */
const FULL: Record<MeasurementType, number | null> = {
  Rating: 10,
  PercentCorrect: 100,
  Quantity: null,
};

export interface ChartPlace {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** What changed on one day. */
export interface ChartMark {
  /** Where the day is, and where its number stands: beside the one before when the days are close. */
  x: number;
  numberX: number;
  date: string;
  changes: ChartChange[];
}

/** A result on the chart. */
export interface ChartResult {
  point: ChartPoint;
  /** It stands apart from the others, and the line does not go through it. */
  isCheck: boolean;
}

/** All results by held date, the follow-up checks among them. */
export const resultsOf = ({ points, followUpChecks }: ObjectiveChartData): ChartResult[] =>
  [
    ...points.map((point) => ({ point, isCheck: false })),
    ...followUpChecks.map((point) => ({ point, isCheck: true })),
  ].sort((a, b) => a.point.heldDate.localeCompare(b.point.heldDate));

const dayOf = (date: string): number => Date.parse(date) / DAY;

/** The steps of the scale: 1, 2 or 5, or ten times that. */
function stepsTo(highest: number): number[] {
  const rough = (highest || 1) / 5;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = ten * [1, 2, 5, 10].find((n) => n * ten >= rough * 0.999)!;
  const count = Math.ceil((highest || 1) / step - 0.001);
  return Array.from({ length: count + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

/** Moves places that are too close apart, in their order, and as far as there is room. */
function apart(places: readonly number[], gap: number, from: number, to: number): number[] {
  const least = Math.min(gap, (to - from) / Math.max(1, places.length - 1));
  const moved = [...places];
  for (let i = 1; i < moved.length; i++) moved[i] = Math.max(moved[i], moved[i - 1] + least);
  for (let i = moved.length - 1; i >= 0; i--) {
    moved[i] = Math.min(moved[i], i === moved.length - 1 ? to : moved[i + 1] - least);
  }
  return moved;
}

function byDay(changes: readonly ChartChange[]): { date: string; changes: ChartChange[] }[] {
  const days = new Map<string, ChartChange[]>();
  for (const change of changes) {
    days.set(change.date, [...(days.get(change.date) ?? []), change]);
  }
  return [...days].map(([date, of]) => ({ date, changes: of }));
}

export function chartLayout(chart: ObjectiveChartData, width: number) {
  const { baseline, target, measurementType } = chart;
  const results = resultsOf(chart);
  const days = byDay(chart.changes);
  const levels = [baseline, target].filter((v) => v !== null);
  const steps = stepsTo(
    FULL[measurementType] ?? Math.max(0, ...levels, ...results.map((r) => r.point.value)),
  );
  const highest = steps[steps.length - 1];
  const longest = Math.max(...steps.map((n) => String(n).length));
  const plot: ChartPlace = {
    left: (longest + (measurementType === 'PercentCorrect' ? 1 : 0)) * LETTER + 12,
    right: width - AFTER,
    top: days.length ? 32 : 12,
    bottom: CHART_HEIGHT - BELOW,
  };
  // A point on the edge is not cut, and does not stand on the scale.
  const [from, to] = [plot.left + 8, plot.right - 8];

  const dates = [...results.map((r) => r.point.heldDate), ...days.map((d) => d.date)].sort();
  const [firstDay, lastDay] = [dates[0], dates[dates.length - 1]];
  const xOf = (date: string): number =>
    firstDay === lastDay
      ? (from + to) / 2
      : from + ((to - from) * (dayOf(date) - dayOf(firstDay))) / (dayOf(lastDay) - dayOf(firstDay));
  const yOf = (value: number): number => plot.bottom - (value / highest) * (plot.bottom - plot.top);

  const xs = apart(
    results.map((r) => xOf(r.point.heldDate)),
    10,
    from,
    to,
  );
  const placed = results.map((r, i) => ({ ...r, x: xs[i], y: yOf(r.point.value) }));
  const room = results.length > 1 ? (to - from) / (results.length - 1) : to - from;

  /** Between the sessions before that day and those after it, also when these had to move. */
  const markOf = (date: string): number => {
    const before = placed.filter(({ point }) => point.heldDate < date).at(-1);
    const after = placed.find(({ point }) => point.heldDate > date);
    return Math.min(Math.max(xOf(date), before?.x ?? from), after?.x ?? to);
  };
  const markXs = days.map((d) => markOf(d.date));
  const numberXs = apart(markXs, 20, from, to);

  return {
    plot,
    steps: steps.map((value) => ({ value, y: yOf(value) })),
    results: placed,
    line: placed
      .filter((r) => !r.isCheck)
      .map(({ x, y }) => `${x},${y}`)
      .join(' '),
    radius: Math.min(5, Math.max(2.5, room / 2 - 0.5)),
    marks: days.map((d, i): ChartMark => ({ ...d, x: markXs[i], numberX: numberXs[i] })),
    /** The first and the last day, or the only one. */
    days:
      firstDay === lastDay
        ? [{ date: firstDay, x: (from + to) / 2, anchor: 'middle' }]
        : [
            { date: firstDay, x: plot.left, anchor: 'start' },
            { date: lastDay, x: plot.right, anchor: 'end' },
          ],
    yOf,
  };
}

/** The first line of each of the texts at these heights, given how many lines it has, so that none covers another. Highest first. */
export function namesApart(names: readonly { y: number; lines: number }[]): number[] {
  const heights = names.map(({ lines }) => lines * LINE_HEIGHT);
  const tops = names.map(({ y }, i) => Math.max(0, y - heights[i] / 2));
  for (let i = 1; i < tops.length; i++) {
    const over = tops[i - 1] + heights[i - 1] + 2 - tops[i];
    if (over <= 0) continue;
    tops[i - 1] = Math.max(0, tops[i - 1] - over / 2);
    tops[i] = tops[i - 1] + heights[i - 1] + 2;
  }
  // The letters of a line stand on its foot.
  return tops.map((top) => top + LINE_HEIGHT - 3);
}
