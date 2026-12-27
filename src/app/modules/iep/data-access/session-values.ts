import { IepPerson, MeasurementType } from './models';
import {
  IepSessionRecord,
  KeptRecord,
  ResultValues,
  SessionGap,
  SessionObjective,
  SessionRecordValues,
} from './session-models';

/** The record of a session as its page holds it, with the results by the id of their objective. */
export interface RecordOnPage extends Omit<SessionRecordValues, 'results'> {
  results: Readonly<Record<string, ResultValues>>;
}

/** What the record says beside its results. */
export const DETAILS = ['heldDate', 'actualMinutes', 'sessionNote', 'internalNote'] as const;
export type RecordDetail = (typeof DETAILS)[number];

export const NO_RESULT: ResultValues = {
  score: null,
  quantity: null,
  correct: null,
  attempts: null,
  helpGiven: null,
  note: null,
};
export const NO_RECORD: RecordOnPage = {
  heldDate: null,
  actualMinutes: null,
  sessionNote: null,
  internalNote: null,
  results: {},
};

/** Whether it says how the student did. 0 does. The help given and a note alone do not, and the API keeps neither without a result. */
export const hasResult = (value: ResultValues | null | undefined): boolean =>
  !!value && (value.score ?? value.quantity ?? value.attempts ?? null) !== null;

/** A help given or a note that waits for a result. The API keeps neither without one. */
export const isLoose = (value: ResultValues | null | undefined): boolean =>
  !!value && !hasResult(value) && !!(value.helpGiven || value.note?.trim());

/** Who brought the session to where it is now. */
export function lastActor(s: IepSessionRecord): IepPerson | null {
  if (s.status === 'NotHeld') return s.notHeld?.by ?? null;
  return s.status === 'Draft' ? s.recordedBy : (s.completedBy ?? s.signedBy);
}

/** Mastered or Stopped: it gets no more results, but for the follow-up check of a Mastered one. */
export const isOver = ({ status }: Pick<SessionObjective, 'status'>): boolean =>
  status === 'Mastered' || status === 'Stopped';

/** With at most one decimal. */
export const percentOf = ({
  correct,
  attempts,
}: Pick<ResultValues, 'correct' | 'attempts'>): number =>
  attempts ? Math.round((1000 * (correct ?? 0)) / attempts) / 10 : 0;

/** A result of an objective as it is shown: a percent has at most one decimal, as on the board. */
export const shownResult = (value: number, type: MeasurementType): number =>
  type === 'PercentCorrect' ? Math.round(10 * value) / 10 : value;

/** A text as the API keeps it. */
const written = (text: string | null): string | null => text?.trim() || null;

const ofResult = (v: ResultValues): ResultValues => ({
  score: v.score,
  quantity: v.quantity,
  correct: v.correct,
  attempts: v.attempts,
  helpGiven: v.helpGiven,
  note: written(v.note),
});

/** What the API says is recorded, by everybody. */
export function recordOf(session: IepSessionRecord): RecordOnPage {
  const { heldDate, actualMinutes, sessionNote, internalNote, board } = session;
  return {
    heldDate,
    actualMinutes,
    sessionNote,
    internalNote,
    results: Object.fromEntries(
      board.flatMap((o) => (o.result ? [[o.objectiveId, ofResult(o.result)]] : [])),
    ),
  };
}

/** What a change kept of the record. */
export const recordKept = ({ results, ...details }: KeptRecord): RecordOnPage => ({
  ...details,
  results: Object.fromEntries(results.map((r) => [r.objectiveId, ofResult(r.result)])),
});

/**
 * What is sent: each objective that the person records, blank when it has no result, because only that clears one. What they do not
 * record is left out, and stays as it is. A help given or a note without a result is refused, so it waits on the page.
 */
export function toSend(
  record: RecordOnPage,
  board: readonly SessionObjective[],
): SessionRecordValues {
  return {
    heldDate: record.heldDate,
    actualMinutes: record.actualMinutes,
    sessionNote: written(record.sessionNote),
    internalNote: written(record.internalNote),
    results: board
      .filter((o) => o.canRecord)
      .map(({ objectiveId }) => {
        const value = record.results[objectiveId];
        return { objectiveId, ...(hasResult(value) ? ofResult(value) : NO_RESULT) };
      }),
  };
}

export function sameResult(
  a: ResultValues | null | undefined,
  b: ResultValues | null | undefined,
): boolean {
  if (!hasResult(a) || !hasResult(b)) return hasResult(a) === hasResult(b);
  return JSON.stringify(ofResult(a!)) === JSON.stringify(ofResult(b!));
}

const sameDetail = (a: RecordOnPage, b: RecordOnPage, key: RecordDetail): boolean =>
  key === 'heldDate' || key === 'actualMinutes'
    ? a[key] === b[key]
    : written(a[key]) === written(b[key]);

/** The same to the eye: what waits for a result counts too, though it is never sent. */
export const looksSame: typeof sameResult = (a, b) =>
  sameResult(a, b) &&
  (hasResult(a) ||
    JSON.stringify(ofResult(a ?? NO_RESULT)) === JSON.stringify(ofResult(b ?? NO_RESULT)));

/** The details, and the ids of the objectives, in which two records say something else. */
export function differences(a: RecordOnPage, b: RecordOnPage, isSame = sameResult) {
  const ids = [...new Set([...Object.keys(a.results), ...Object.keys(b.results)])];
  return {
    details: DETAILS.filter((key) => !sameDetail(a, b, key)),
    objectives: ids.filter((id) => !isSame(a.results[id], b.results[id])),
  };
}

export function sameRecord(a: RecordOnPage, b: RecordOnPage, isSame = sameResult): boolean {
  const { details, objectives } = differences(a, b, isSame);
  return !details.length && !objectives.length;
}

/**
 * The record on the page after an answer. What the person changed since `known` was there stays as it is, and the rest is what the
 * answer says.
 */
export function follow(
  page: RecordOnPage,
  known: RecordOnPage,
  answer: RecordOnPage,
): RecordOnPage {
  const next = { ...page };
  const results: Record<string, ResultValues> = { ...page.results };
  const { details, objectives } = differences(known, answer);
  const take = <K extends RecordDetail>(key: K) => {
    if (sameDetail(page, known, key)) next[key] = answer[key];
  };
  for (const key of details) take(key);
  for (const id of objectives) {
    if (!sameResult(page.results[id], known.results[id])) continue;
    if (answer.results[id]) results[id] = answer.results[id];
    else delete results[id];
  }
  return { ...next, results };
}

/**
 * What the session needs before it is Complete, with the codes of the API (`Session.Missing` there). The page works it out by itself,
 * because the list follows each tap and what is typed, also without a connection. Whether a session becomes Complete is up to the API.
 */
export function missingOf(record: RecordOnPage): SessionGap[] {
  const missing: SessionGap[] = [];
  if (!Object.values(record.results).some(hasResult)) missing.push('Result');
  if (!record.heldDate) missing.push('HeldDate');
  if (record.actualMinutes === null) missing.push('ActualMinutes');
  return missing;
}

/** Why an objective cannot be recorded, with the texts of the refusals of the API. */
export const NOT_RECORDED: Record<
  NonNullable<SessionObjective['notRecordedBecause']>,
  `iep.errors.session_results.${string}`
> = {
  NotYours: 'iep.errors.session_results.not_yours',
  Mastered: 'iep.errors.session_results.mastered',
  BeforeCheck: 'iep.errors.session_results.before_check',
  Stopped: 'iep.errors.session_results.stopped',
  NoResponsible: 'iep.errors.session_results.no_responsible',
};
