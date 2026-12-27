import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, AuthService, NavBadgesService } from '@core';
import { Observable, firstValueFrom, fromEvent } from 'rxjs';
import { IepApi } from './iep.api';
import { CONFLICT, iepErrorKey } from './iep.store';
import { IepSessionRecord, ResultValues, SessionGap, SessionObjective } from './session-models';
import {
  NOT_RECORDED,
  NO_RECORD,
  NO_RESULT,
  RecordDetail,
  RecordOnPage,
  follow,
  hasResult,
  isLoose,
  lastActor,
  looksSame,
  missingOf,
  recordOf,
  sameRecord,
  sameResult,
  toSend,
} from './session-values';

/** How long after the last tap the page saves by itself. */
const SAVE_AFTER = 2_000;
/** The pauses before it tries again, one after the other. The last one stays. */
const PAUSES = [2_000, 5_000, 10_000, 20_000, 40_000, 60_000];
/** How long the page is held for a save when somebody leaves it. Then it asks. */
const LEAVE_AFTER = 5_000;
/** After so many refusals in a row something else is wrong, and it waits like after a lost connection. */
const MOST_REFUSALS = 10;

const MISSING = 'iep.sessions.missing';
/** The held date is refused, and nothing else of the record. */
const OF_THE_HELD_DATE = new Set(['iep.sessions.held_in_future', 'iep.sessions.held_before_start']);

/** What the person does with the session as a whole. */
export type SessionStep = 'start' | 'undoStart' | 'later' | 'sign' | 'complete';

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

/** Somebody else changed the status of the session. */
export interface MovedOn {
  session: IepSessionRecord;
  /** Null when nothing was lost. */
  lost: LostRecord | null;
}

/** What the page had and can no longer save, beside what was saved of it. */
export interface LostRecord {
  page: RecordOnPage;
  saved: RecordOnPage;
  /** To name the objectives. */
  board: readonly SessionObjective[];
}

type StepCall = (session: IepSessionRecord, record: RecordOnPage) => Observable<IepSessionRecord>;
/** `again`: only an answer was lost before, and the step can be taken now. */
type StepOutcome = 'taken' | 'again' | 'refused';

/** The API was not reached or cannot answer now. The same request can work later. */
const isAway = ({ status }: ApiError): boolean =>
  status === 0 || status >= 500 || [401, 408, 429].includes(status);

/**
 * The open session and its record. It saves by itself a moment after the last tap: always the whole record, one request at a time.
 * Provided by the page.
 *
 * `record` is what the page shows and `saved` what the API is known to have. An answer changes only what the person has not touched
 * since it was asked for.
 */
@Injectable()
export class SessionRecordStore {
  private readonly api = inject(IepApi);
  private readonly auth = inject(AuthService);
  private readonly badges = inject(NavBadgesService);
  private readonly document = inject(DOCUMENT);

  /** As the API said it last. */
  readonly session = signal<IepSessionRecord | null>(null);
  readonly loading = signal(true);
  /** Why there is no session to show. Null with neither a session nor loading means that it can be tried again. */
  readonly error = signal<string | null>(null);

  readonly record = signal<RecordOnPage>(NO_RECORD);
  private readonly saved = signal<RecordOnPage>(NO_RECORD);
  /** What was sent and never answered. The API can have it all the same. */
  private readonly unanswered = signal<readonly RecordOnPage[]>([]);

  readonly saving = signal(false);
  /** The last request did not get through. It is tried again. */
  readonly failing = signal(false);
  /** Why the record is refused as it is. Only another change helps. */
  readonly refusal = signal<string | null>(null);
  /** The step that is on its way. */
  readonly step = signal<SessionStep | null>(null);
  /** Why the last step was not taken. */
  readonly stepError = signal<string | null>(null);
  /** What the API said is missing when it refused a step. Any change forgets it. */
  readonly refusedFor = signal<readonly SessionGap[] | null>(null);
  /** Somebody else changed the record. It is as they left it, and nothing is saved before the person has chosen. */
  readonly conflict = signal<IepSessionRecord | null>(null);
  readonly movedOn = signal<MovedOn | null>(null);
  /** What was not saved when the session itself was lost: it is gone, or no longer for this person. */
  readonly lost = signal<LostRecord | null>(null);
  /** By the id of the objective. */
  readonly refused = signal<ReadonlyMap<string, RefusedResult>>(new Map());
  readonly refusedDay = signal<{ day: string | null; key: string; startDate: string } | null>(null);
  private readonly taps = signal<readonly Tap[]>([]);

  readonly canUndo = computed(() => this.taps().length > 0);
  readonly missing = computed(() => this.refusedFor() ?? missingOf(this.record()));
  /** The cards: those of the API, and those that went from the board with a result that is not saved. */
  readonly board = computed(() => {
    const board = this.session()?.board ?? [];
    const gone = [...this.refused().values()].filter(
      (r) => !board.some((o) => o.objectiveId === r.objective.objectiveId),
    );
    return [
      ...board,
      ...gone.map((r) => ({ ...r.objective, canRecord: false, notRecordedBecause: null })),
    ];
  });
  /** The record without what the API refused. */
  private readonly sendable = computed(() => {
    const record = this.record();
    const refused = this.refusedDay();
    return refused && refused.day === record.heldDate
      ? { ...record, heldDate: this.saved().heldDate }
      : record;
  });
  private readonly isDirty = computed(
    () => this.unanswered().length > 0 || !sameRecord(this.sendable(), this.saved()),
  );
  /** The objectives with a help given or a note whose result was taken back. */
  readonly loose = computed(() =>
    this.board().filter((o) => isLoose(this.record().results[o.objectiveId])),
  );
  readonly isUnsaved = computed(
    () =>
      this.isDirty() ||
      this.loose().length > 0 ||
      !!this.conflict() ||
      this.record().heldDate !== this.sendable().heldDate,
  );
  /** Nothing is recorded yet but what the start filled in. A note that waits for a result is something too. */
  readonly canUndoStart = computed(() => {
    const { sessionNote, internalNote, results } = this.record();
    const session = this.session();
    return (
      session?.status === 'Draft' &&
      session.canRecord &&
      !sessionNote?.trim() &&
      !internalNote?.trim() &&
      !Object.values(results).some((v) => hasResult(v) || isLoose(v))
    );
  });
  /** Nothing is recorded while the start is being undone: it would be gone with it. */
  readonly isHeld = computed(() => this.step() === 'undoStart');

  private id = '';
  private isClosed = false;
  /** The request that is on its way, with all that follows on it. */
  private running: Promise<unknown> | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  /** `timer` waits to try again, and not for the next tap. */
  private isPausing = false;
  private failures = 0;

  constructor() {
    const { defaultView: window } = this.document;
    fromEvent(this.document, 'visibilitychange')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        // The browser can end a page that is out of sight.
        if (this.document.visibilityState === 'hidden') void this.save();
        else this.tryNow();
      });
    fromEvent(window!, 'online')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.tryNow());
    inject(DestroyRef).onDestroy(() => {
      this.isClosed = true;
      clearTimeout(this.timer);
    });
  }

  async open(id: string): Promise<void> {
    this.id = id;
    this.forget();
    this.session.set(null);
    this.error.set(null);
    this.loading.set(true);
    try {
      const session = await firstValueFrom(this.api.session(id));
      if (this.isLeft(id)) return;
      this.saved.set(recordOf(session));
      this.record.set(recordOf(session));
      this.session.set(session);
    } catch (e) {
      if (!this.isLeft(id)) this.lose(e as ApiError);
    }
    this.loading.set(false);
  }

  retry(): void {
    void this.open(this.id);
  }

  // ---- what the person does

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
    this.touched();
  }

  private write(objectiveId: string, value: ResultValues | undefined): void {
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
    this.touched();
  }

  private touched(): void {
    this.refusal.set(null);
    this.refusedFor.set(null);
    this.stepError.set(null);
    // It goes with the next try, which does not come sooner for it.
    if (this.isPausing || this.conflict()) return;
    this.wait(SAVE_AFTER);
  }

  // ---- saving

  /** Saves now what is not saved. While a request is on its way it waits for that one. */
  save(): Promise<void> {
    if (this.running) {
      return this.running.then(() => (this.failing() ? undefined : this.save()));
    }
    this.stopWaiting();
    if (!this.session()?.canRecord || this.conflict() || this.refusal()) return Promise.resolve();
    if (!this.isDirty()) {
      this.failing.set(false);
      return Promise.resolve();
    }
    return this.run(() => this.sendUntilTaken());
  }

  /** After a lost connection, without waiting for the pause to end. */
  tryNow(): void {
    if (this.failing()) void this.save();
  }

  /** Saves before the page is left. Whoever has to wait too long is asked instead. */
  async saveToLeave(): Promise<void> {
    if (!this.isDirty()) return;
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<void>((resolve) => (timer = setTimeout(resolve, LEAVE_AFTER)));
    await Promise.race([this.save(), late]);
    clearTimeout(timer!);
  }

  private async run<T>(task: () => Promise<T>): Promise<T> {
    const running = task();
    this.running = running;
    try {
      return await running;
    } finally {
      this.running = null;
    }
  }

  private async sendUntilTaken(): Promise<void> {
    this.saving.set(true);
    let again = true;
    for (let i = 0; again && i < MOST_REFUSALS; i++) again = await this.sendOnce();
    this.saving.set(false);
    if (again) this.tryLater();
  }

  /** @returns Whether there is something to send at once: what is left after a refusal. */
  private async sendOnce(): Promise<boolean> {
    const session = this.session()!;
    const sent = this.sendable();
    try {
      const answer = await firstValueFrom(
        this.api.recordSession(session, toSend(sent, session.board), true),
      );
      if (!this.isLeft(session.id)) this.take(answer, sent);
      return false;
    } catch (e) {
      if (this.isLeft(session.id)) return false;
      const error = e as ApiError;
      if (isAway(error)) {
        this.unanswered.update((all) => [...all, sent]);
        this.tryLater();
        return false;
      }
      return this.isRefusedInPart(error, sent) || this.readAgain(error);
    }
  }

  /** The answer to what was `sent`. */
  private take(answer: IepSessionRecord, sent: RecordOnPage): void {
    this.reached();
    this.adopt(answer, sent);
  }

  /**
   * One value stands in the way of all the others. It is taken out and shown as refused.
   *
   * @returns Whether that was so.
   */
  private isRefusedInPart(error: ApiError, sent: RecordOnPage): boolean {
    const saved = this.saved();
    if (OF_THE_HELD_DATE.has(error.code) && sent.heldDate !== saved.heldDate) {
      const startDate = (error.args?.['startDate'] as string) ?? '';
      this.refusedDay.set({ day: sent.heldDate, key: iepErrorKey(error)!, startDate });
      return true;
    }
    const id = error.args?.['objectiveId'] as string | undefined;
    if (!id || sameResult(sent.results[id], saved.results[id])) return false;
    this.refuse(id, iepErrorKey(error)!);
    this.write(id, saved.results[id]);
    this.taps.update((taps) => taps.filter((t) => t.objectiveId !== id));
    return true;
  }

  /** The session is not as the page has it, or the person may no longer record it. */
  private async readAgain(error: ApiError): Promise<boolean> {
    const isOfSession =
      error.code === CONFLICT ||
      error.code.startsWith('iep.') ||
      error.status === 403 ||
      error.status === 404;
    if (!isOfSession) {
      this.refusal.set(iepErrorKey(error) ?? 'errors.unavailable');
      return false;
    }
    const { id } = this;
    try {
      const now = await firstValueFrom(this.api.session(id));
      return !this.isLeft(id) && this.reconcile(now);
    } catch (e) {
      if (this.isLeft(id)) return false;
      if (isAway(e as ApiError)) this.tryLater();
      else this.lose(e as ApiError);
      return false;
    }
  }

  /**
   * Takes the session as it is now. When its record is one that this page sent, only an answer was lost, and the page goes on. When
   * somebody else changed the record, the person chooses.
   *
   * @returns Whether something is left to save.
   */
  private reconcile(now: IepSessionRecord): boolean {
    const before = this.session()!;
    const theirs = recordOf(now);
    const page = this.sendable();
    const known =
      before.status === 'Planned'
        ? this.saved()
        : [this.saved(), ...this.unanswered(), page].find((r) => sameRecord(r, theirs));
    if (now.canRecord && !known) {
      this.reached();
      this.conflict.set(now);
      return false;
    }
    const isOwn = this.isOwnStep(now);
    // The sheet has said before a signature what waits for a result and is not kept.
    const isSame = isOwn ? sameResult : looksSame;
    const lost =
      now.canRecord || sameRecord(this.record(), theirs, isSame) ? null : this.unsaved(isSame);
    const isMoved =
      now.status !== before.status ||
      (before.canRecord && !now.canRecord) ||
      (before.canStart && !now.canStart);
    if (lost || (isMoved && !isOwn)) this.movedOn.set({ session: now, lost });
    this.reached();
    this.adopt(now, known ?? this.saved());
    return now.canRecord && this.isDirty();
  }

  /** The person did it, and only the answer did not arrive. */
  private isOwnStep(now: IepSessionRecord): boolean {
    if (now.status === 'Planned') return this.step() === 'undoStart';
    return now.iep.status === 'Active' && lastActor(now)?.id === this.auth.user()?.id;
  }

  /** What the page has and the API has not. */
  private unsaved(isSame = looksSame): LostRecord | null {
    const page = this.record();
    const saved = this.saved();
    return sameRecord(page, saved, isSame) ? null : { page, saved, board: this.board() };
  }

  /** @param known What the API had, or got, when it gave this answer. */
  private adopt(now: IepSessionRecord, known: RecordOnPage): void {
    // The menu counts the sessions that wait for the person, however this page learns of it.
    if (now.status !== this.session()?.status) this.badges.refresh(true);
    const theirs = recordOf(now);
    const before = this.record();
    const saved = this.saved();
    this.saved.set(theirs);
    if (!now.canRecord) {
      this.record.set(theirs);
      this.taps.set([]);
      this.session.set(now);
      return;
    }
    const next = follow(before, known, theirs);
    const results: Record<string, ResultValues> = { ...next.results };
    for (const id of new Set([...Object.keys(results), ...Object.keys(theirs.results)])) {
      const objective = now.board.find((o) => o.objectiveId === id);
      if (objective?.canRecord) continue;
      // It was stopped, or given to somebody else, since it was tapped.
      const isTouched = !sameResult(results[id], saved.results[id]);
      if (isTouched && !sameResult(results[id], theirs.results[id])) {
        this.refuse(id, NOT_RECORDED[objective?.notRecordedBecause ?? 'NotYours']);
      }
      if (theirs.results[id]) results[id] = theirs.results[id];
      else delete results[id];
    }
    this.record.set({ ...next, results });
    // A tap is taken back only while the card is as the taps left it.
    this.taps.update((taps) =>
      taps.filter(
        ({ objectiveId: id }) =>
          sameResult(before.results[id], results[id]) &&
          now.board.some((o) => o.objectiveId === id && o.canRecord),
      ),
    );
    this.session.set(now);
  }

  private refuse(id: string, key: string): void {
    // A second refusal of the same tap says no more.
    const objective =
      this.session()?.board.find((o) => o.objectiveId === id) ?? this.refused().get(id)?.objective;
    if (!objective) return;
    const value = this.record().results[id] ?? null;
    this.refused.update((all) => new Map(all).set(id, { objective, key, value }));
  }

  /** @param whose The page's own values replace those that are there, or those that are there replace the page's. */
  choose(whose: 'mine' | 'theirs'): void {
    const now = this.conflict();
    if (!now) return;
    this.conflict.set(null);
    if (whose === 'theirs') {
      this.record.set(recordOf(now));
      this.refusedDay.set(null);
      this.taps.set([]);
    }
    // Whatever differs from it on the page was chosen.
    this.adopt(now, recordOf(now));
    void this.save();
  }

  // ---- the steps

  start(): Promise<boolean> {
    return this.go('start', (session) => this.api.startSession(session));
  }

  undoStart(): Promise<boolean> {
    return this.go('undoStart', (session) => this.api.undoSessionStart(session));
  }

  saveForLater(): Promise<boolean> {
    return this.go('later', (session, record) =>
      this.api.recordSession(session, toSend(record, session.board), false),
    );
  }

  sign(finishLater: boolean): Promise<boolean> {
    return this.go('sign', (session, record) =>
      this.api.signSession(session, toSend(record, session.board), finishLater),
    );
  }

  complete(): Promise<boolean> {
    return this.go('complete', (session, record) =>
      this.api.completeSession(session, toSend(record, session.board)),
    );
  }

  /** @returns Whether the session is where the step leads. */
  private async go(step: SessionStep, call: StepCall): Promise<boolean> {
    // The held date that was refused is not signed as another one.
    const isHeldBack =
      (step === 'sign' || step === 'complete') &&
      this.record().heldDate !== this.sendable().heldDate;
    if (this.step() || !this.session() || isHeldBack) return false;
    this.step.set(step);
    this.stepError.set(null);
    this.refusedFor.set(null);
    this.movedOn.set(null);
    while (this.running) await this.running;
    this.stopWaiting();
    let outcome = await this.run(() => this.sendStep(step, call));
    if (outcome === 'again') outcome = await this.run(() => this.sendStep(step, call));
    if (outcome === 'again') this.stepError.set('iep.sessions.conflict');
    this.step.set(null);
    if (!this.isClosed && this.isDirty() && !this.isPausing) this.wait(SAVE_AFTER);
    return outcome === 'taken';
  }

  /** What was taken back has to be gone there too, and nothing else may have turned up since. */
  private async isCleared(): Promise<boolean> {
    if (this.isDirty()) await this.sendUntilTaken();
    if (!this.session() || this.conflict() || this.movedOn() || this.isClosed) return false;
    if (this.canUndoStart() && !this.failing()) return true;
    this.stepError.set(this.failing() ? 'iep.record.notReached' : 'iep.errors.sessions.has_record');
    return false;
  }

  private async sendStep(step: SessionStep, call: StepCall): Promise<StepOutcome> {
    if (!this.session() || this.conflict() || this.isClosed) return 'refused';
    if (step === 'undoStart' && !(await this.isCleared())) return 'refused';
    const session = this.session()!;
    const sent = this.sendable();
    try {
      const answer = await firstValueFrom(call(session, sent));
      if (this.isLeft(session.id)) return 'refused';
      this.take(answer, sent);
      return 'taken';
    } catch (e) {
      if (this.isLeft(session.id)) return 'refused';
      const error = e as ApiError;
      const key = iepErrorKey(error);
      if (isAway(error)) {
        this.stepError.set('iep.record.notReached');
        if (step !== 'start' && step !== 'undoStart') {
          this.unanswered.update((all) => [...all, sent]);
          this.tryLater();
        }
        return 'refused';
      }
      if (error.code === MISSING) {
        this.refusedFor.set((error.args?.['missing'] ?? []) as SessionGap[]);
        return 'refused';
      }
      // Nothing is signed without a value that the person has not seen refused.
      if (this.isRefusedInPart(error, sent)) {
        this.stepError.set(key);
        return 'refused';
      }
      await this.readAgain(error);
      if (this.isDone(step)) return 'taken';
      if (!this.session() || this.conflict() || this.movedOn() || this.refusal()) return 'refused';
      if (this.failing()) {
        this.stepError.set('iep.record.notReached');
        return 'refused';
      }
      // The page knew its own record again. Another day of a Planned session is for the person to see first.
      if (error.code === CONFLICT && step !== 'start') return 'again';
      this.stepError.set(error.code === CONFLICT ? 'iep.sessions.conflict' : key);
      return 'refused';
    }
  }

  /** The step was taken before, and its answer was lost. */
  private isDone(step: SessionStep): boolean {
    const session = this.session();
    if (!session || this.conflict() || this.movedOn()) return false;
    switch (step) {
      case 'start':
        return session.status === 'Draft';
      case 'undoStart':
        return session.status === 'Planned';
      case 'later':
        return session.status === 'Draft' && !session.runningSince && !this.isDirty();
      case 'sign':
        return session.status === 'Incomplete' || session.status === 'Complete';
      case 'complete':
        return session.status === 'Complete';
    }
  }

  // ---- the connection

  private reached(): void {
    this.failures = 0;
    this.unanswered.set([]);
    this.failing.set(false);
  }

  private tryLater(): void {
    this.failing.set(true);
    this.wait(PAUSES[Math.min(this.failures++, PAUSES.length - 1)]);
    this.isPausing = true;
  }

  private wait(pause: number): void {
    this.stopWaiting();
    if (!this.isClosed) this.timer = setTimeout(() => void this.save(), pause);
  }

  private stopWaiting(): void {
    clearTimeout(this.timer);
    this.isPausing = false;
  }

  /** There is nothing to show any more. */
  private lose(error: ApiError): void {
    const lost = this.session() && this.unsaved();
    this.forget();
    this.lost.set(lost);
    this.session.set(null);
    // One that the API does not know is said as for one that the person cannot see.
    this.error.set(
      iepErrorKey(error) ?? (error.status === 403 ? 'iep.errors.sessions.not_found' : null),
    );
  }

  private forget(): void {
    this.stopWaiting();
    this.reached();
    this.record.set(NO_RECORD);
    this.saved.set(NO_RECORD);
    this.taps.set([]);
    this.refusal.set(null);
    this.stepError.set(null);
    this.refusedFor.set(null);
    this.conflict.set(null);
    this.movedOn.set(null);
    this.lost.set(null);
    this.refused.set(new Map());
    this.refusedDay.set(null);
  }

  /** The page was closed, or shows another session. */
  private isLeft(id: string): boolean {
    return this.isClosed || id !== this.id;
  }
}
