import { Signal, computed, signal } from '@angular/core';
import { ApiError } from '@core';
import { iepErrorKey } from './iep.store';
import type { SessionQuestion } from './session-file-models';
import { IepSessionRecord, ResultValues, SessionGap, SessionObjective } from './session-models';
import {
  NO_RECORD,
  NO_RESULT,
  RecordDetail,
  RecordOnPage,
  hasResult,
  isLoose,
  missingOf,
  sameResult,
} from './session-values';

/** The held date is refused, and nothing else of the record. The last one can be about a new result too. */
const OF_THE_HELD_DATE = new Set([
  'iep.sessions.held_in_future',
  'iep.sessions.held_before_start',
  'iep.session_results.before_check',
]);
export const MISSING = 'iep.sessions.missing';
export const QUESTION_GONE = 'iep.session_answers.question_not_found';

/** What somebody did on a card, to take it back. */
interface Tap {
  objectiveId: string;
  before: ResultValues | undefined;
  /** It took everything away, the note too. */
  isClear: boolean;
}

/** A result that the API does not take, because of its objective. */
export interface RefusedResult {
  /** As it was on the board. It can be gone from there. */
  objective: SessionObjective;
  key: string;
  /** What was tapped and is not saved. */
  value: ResultValues | null;
}

/** The API was not reached or cannot answer now. The same request can work later. */
export const isAway = ({ status }: ApiError): boolean =>
  status === 0 || status >= 500 || [401, 408, 429].includes(status);

/**
 * A record that a person fills in on the board and in the sheet: that of a session while it is recorded (`SessionRecordStore`), or a
 * copy of the one of a Complete session (`SessionChangeStore`). What becomes of it is up to each of the two.
 *
 * `record` is what the page shows and `saved` what the API is known to have.
 */
export abstract class RecordEditing {
  /** As the API said it last. */
  readonly session = signal<IepSessionRecord | null>(null);
  readonly record = signal<RecordOnPage>(NO_RECORD);
  protected readonly saved = signal<RecordOnPage>(NO_RECORD);
  /** The cards. */
  abstract readonly board: Signal<readonly SessionObjective[]>;
  /** The step that is on its way. */
  abstract readonly step: Signal<string | null>;
  /** Nothing is recorded meanwhile. */
  abstract readonly isHeld: Signal<boolean>;

  /** Why the last step was not taken. */
  readonly stepError = signal<string | null>(null);
  /** What the API said is missing when it refused a step. Any change forgets it. */
  protected readonly refusedFor = signal<readonly SessionGap[] | null>(null);
  /** By the id of the objective. */
  readonly refused = signal<ReadonlyMap<string, RefusedResult>>(new Map());
  readonly refusedDay = signal<{ day: string | null; key: string; startDate: string } | null>(null);
  protected readonly taps = signal<readonly Tap[]>([]);

  readonly canUndo = computed(() => this.taps().length > 0);
  readonly missing = computed(() => this.refusedFor() ?? missingOf(this.record(), this.session()));
  /** The objectives with a help given or a note whose result was taken back. */
  readonly loose = computed(() =>
    this.board().filter((o) => isLoose(this.record().results[o.objectiveId])),
  );

  /** The person changed something. */
  protected abstract touched(): void;

  /** Records a result. One tap is one step to take back. */
  tap(objectiveId: string, change: Partial<ResultValues>): void {
    if (this.isHeld()) return;
    const before = this.record().results[objectiveId];
    const after = { ...(before ?? NO_RESULT), ...change };
    if (JSON.stringify(after) === JSON.stringify(before)) return;
    this.taps.update((taps) => [...taps, { objectiveId, before, isClear: false }]);
    this.put(objectiveId, after);
  }

  /** The objective was not worked on. */
  clear(objectiveId: string): void {
    const before = this.record().results[objectiveId];
    if (!before || this.isHeld()) return;
    this.taps.update((taps) => [...taps, { objectiveId, before, isClear: true }]);
    this.put(objectiveId, undefined);
  }

  /** Lets go of what waits for a result, once the person has said so. */
  dropLoose(): void {
    for (const { objectiveId } of this.loose()) this.write(objectiveId, undefined);
  }

  /** Typing is no tap. */
  setNote(objectiveId: string, note: string): void {
    if (this.isHeld()) return;
    this.put(objectiveId, { ...(this.record().results[objectiveId] ?? NO_RESULT), note });
  }

  /** Takes the last tap back, and says on which objective. */
  undo(): SessionObjective | null {
    const tap = this.taps().at(-1);
    if (!tap || this.isHeld()) return null;
    this.taps.update((taps) => taps.slice(0, -1));
    const now = this.record().results[tap.objectiveId];
    // What was typed since is no part of the tap.
    const note = tap.isClear ? (now?.note ?? tap.before?.note) : now?.note;
    const before = { ...(tap.before ?? NO_RESULT), note: note || null };
    this.put(tap.objectiveId, hasResult(before) || before.helpGiven || note ? before : undefined);
    return this.board().find((o) => o.objectiveId === tap.objectiveId) ?? null;
  }

  setDetail<K extends RecordDetail>(key: K, value: RecordOnPage[K]): void {
    if (this.record()[key] === value) return;
    if (key === 'heldDate') this.refusedDay.set(null);
    this.record.update((record) => ({ ...record, [key]: value }));
    this.changed();
  }

  /** Typing an answer is no tap. */
  setAnswer({ id, text: question }: Pick<SessionQuestion, 'id' | 'text'>, text: string): void {
    if (this.isHeld()) return;
    this.record.update((record) => ({
      ...record,
      answers: { ...record.answers, [id]: { question, text: text || null } },
    }));
    this.changed();
  }

  protected write(objectiveId: string, value: ResultValues | undefined): void {
    this.record.update((record) => {
      const results = { ...record.results };
      if (value) results[objectiveId] = value;
      else delete results[objectiveId];
      return { ...record, results };
    });
  }

  private put(objectiveId: string, value: ResultValues | undefined): void {
    this.write(objectiveId, value);
    this.refused.update((all) => new Map([...all].filter(([id]) => id !== objectiveId)));
    this.changed();
  }

  private changed(): void {
    this.refusedFor.set(null);
    this.stepError.set(null);
    this.touched();
  }

  /**
   * One value stands in the way of all the others. It is taken out and shown as refused.
   *
   * @returns Whether that was so.
   */
  protected isRefusedInPart(error: ApiError, sent: RecordOnPage): boolean {
    const saved = this.saved();
    const id = error.args?.['objectiveId'] as string | undefined;
    const isOfResult = !!id && !sameResult(sent.results[id], saved.results[id]);
    if (!isOfResult && OF_THE_HELD_DATE.has(error.code) && sent.heldDate !== saved.heldDate) {
      const startDate = (error.args?.['startDate'] as string) ?? '';
      this.refusedDay.set({ day: sent.heldDate, key: iepErrorKey(error)!, startDate });
      return true;
    }
    if (!isOfResult) return false;
    this.refuse(id, iepErrorKey(error)!);
    this.write(id, saved.results[id]);
    this.taps.update((taps) => taps.filter((t) => t.objectiveId !== id));
    return true;
  }

  protected refuse(id: string, key: string): void {
    // A second refusal of the same tap says no more.
    const objective =
      this.board().find((o) => o.objectiveId === id) ?? this.refused().get(id)?.objective;
    if (!objective) return;
    const value = this.record().results[id] ?? null;
    this.refused.update((all) => new Map(all).set(id, { objective, key, value }));
  }

  protected forget(): void {
    this.record.set(NO_RECORD);
    this.saved.set(NO_RECORD);
    this.taps.set([]);
    this.stepError.set(null);
    this.refusedFor.set(null);
    this.refused.set(new Map());
    this.refusedDay.set(null);
  }
}
