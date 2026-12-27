import type { Direction, IepText, MasteryRule, MeasurementType } from './models';

/** DTOs of the progress of an IEP (`IepProgressMessages.cs` of the API). */

/** What the student did the last time, also in a session with too few attempts. */
export interface LatestResult {
  /** In the measure of the objective. A percent has at most two decimals. */
  value: number;
  /** The day on which the session was held. */
  date: string;
}

/** How far the student is on an objective. */
export interface ObjectiveProgress {
  /** From 0 to 100, with one decimal at most. Null without a baseline or a target, and of a Mastered objective. */
  percent: number | null;
  /** From how many sessions the percent is worked out: 0 to 3. */
  basedOn: number;
  /** Never a follow-up check. */
  latest: LatestResult | null;
  /** The chart has something to show: a result, or a follow-up check, also of an earlier mastery. */
  hasResults: boolean;
}

/** The one follow-up check of a mastery. */
export interface FollowUpCheck {
  /** The first day on which it can be recorded. */
  checkOn: string;
  /** The day has come, and no Complete session has the check. */
  isDue: boolean;
  result: LatestResult | null;
  /** The result had too few attempts, so it says nothing about the skill. */
  isBelowMinimum: boolean;
  /** Whether the result reaches the target as it is now. Null when nothing says so. */
  isHolding: boolean | null;
}

/** The progress of a goal or of the IEP. */
export interface ProgressAverage {
  /** Null when no objective counts. */
  percent: number | null;
  mastered: number;
  /** All objectives but the Stopped and the Pending ones. */
  of: number;
}

export interface ChartPoint {
  sessionId: string;
  heldDate: string;
  value: number;
  /** The session had fewer attempts than the objective asks for, so it does not count. */
  belowMinimum: boolean;
}

/** That something about the objective became another one while the IEP was Active. */
export type ChartChange = { date: string } & (
  | { what: 'Target'; value: number; masteryRule: null }
  /** Null when the baseline was taken away. */
  | { what: 'Baseline'; value: number | null; masteryRule: null }
  | { what: 'MasteryRule'; value: null; masteryRule: MasteryRule }
);

/** What the chart of an objective is drawn from. */
export interface ObjectiveChartData {
  objectiveId: string;
  measurementType: MeasurementType;
  unit: IepText | null;
  /** Also of a rating and a percent. */
  direction: Direction;
  /** As they are now. */
  baseline: number | null;
  target: number | null;
  /** In the order in which the sessions were held. */
  points: ChartPoint[];
  /** The follow-up checks, which are not among the points. Also those of an earlier mastery. */
  followUpChecks: ChartPoint[];
  /** The oldest first. */
  changes: ChartChange[];
}
