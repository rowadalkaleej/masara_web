import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, AuthService, NavBadgesService } from '@core';
import { Observable, firstValueFrom, fromEvent } from 'rxjs';
import { IepApi } from './iep.api';
import { CONFLICT, iepErrorKey } from './iep.store';
import { untilLeftOpen } from './longest-run';
import { MISSING, QUESTION_GONE, RecordEditing, isAway } from './record-editing';
import {
  IepSessionRecord,
  NotHeldReason,
  ResultValues,
  SessionGap,
  SessionObjective,
  SessionStatus,
} from './session-models';
import type { SessionFile } from './session-file-models';
import {
  AnswerOnPage,
  NOT_RECORDED,
  RecordOnPage,
  follow,
  goneAnswers,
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
import { StartRefusal, isBusyCode, startRefusalOf } from './start-refusal';

/** How long after the last tap the page saves by itself. */
const SAVE_AFTER = 2_000;
/** The pauses before it tries again, one after the other. The last one stays. */
const PAUSES = [2_000, 5_000, 10_000, 20_000, 40_000, 60_000];
/** How long the page is held for a save when somebody leaves it. Then it asks. */
const LEAVE_AFTER = 5_000;
/** After so many refusals in a row something else is wrong, and it waits like after a lost connection. */
const MOST_REFUSALS = 10;

/** What the person does with the session as a whole. */
export type SessionStep =
  | 'start'
  | 'undoStart'
  | 'later'
  | 'sign'
  | 'complete'
  | 'notHeld'
  | 'setBack'
  | 'substitute'
  | 'accept'
  | 'reject'
  | 'guardianView';
/** These send the record too. */
const WITH_RECORD: ReadonlySet<SessionStep> = new Set(['later', 'sign', 'complete']);
/** These are about what stands around the record. Why one was refused is said on top of the page. */
const AROUND_RECORD: ReadonlySet<SessionStep> = new Set([
  'notHeld',
  'setBack',
  'substitute',
  'accept',
  'reject',
  'guardianView',
]);

/** Somebody else changed the status of the session. */
export interface MovedOn {
  session: IepSessionRecord;
  /** The status that the page had. */
  from: SessionStatus;
  /** Null when nothing was lost. */
  lost: LostRecord | null;
}

/** What the page had and can no longer save, beside what was saved of it. */
export interface LostRecord {
  page: RecordOnPage;
  saved: RecordOnPage;
  /** To name the objectives. */
  board: readonly Pick<SessionObjective, 'objectiveId' | 'performance' | 'unit'>[];
}

type StepCall = (session: IepSessionRecord, record: RecordOnPage) => Observable<IepSessionRecord>;
/** `again`: only an answer was lost before, and the step can be taken now. */
type StepOutcome = 'taken' | 'again' | 'refused';

/**
 * The open session and its record. It saves by itself a moment after the last tap: always the whole record, one request at a time.
 * Provided by the page.
 *
 * `record` is what the page shows and `saved` what the API is known to have. An answer changes only what the person has not touched
 * since it was asked for.
 */
@Injectable()
export class SessionRecordStore extends RecordEditing {
  private readonly api = inject(IepApi);
  private readonly auth = inject(AuthService);
  private readonly badges = inject(NavBadgesService);
  private readonly document = inject(DOCUMENT);

  readonly loading = signal(true);
  /** Why there is no session to show. Null with neither a session nor loading means that it can be tried again. */
  readonly error = signal<string | null>(null);

  /** What was sent and never answered. The API can have it all the same. */
  private readonly unanswered = signal<readonly RecordOnPage[]>([]);

  readonly saving = signal(false);
  /** The last request did not get through. It is tried again. */
  readonly failing = signal(false);
  /** Why the record is refused as it is. Only another change helps. */
  readonly refusal = signal<string | null>(null);
  /** The step that is on its way. */
  readonly step = signal<SessionStep | null>(null);
  /** The one that `stepError` is about. */
  readonly lastStep = signal<SessionStep | null>(null);
  private readonly isAround = computed(() => {
    const step = this.lastStep();
    return !!step && AROUND_RECORD.has(step);
  });
  /** Why a step of the recording was not taken. */
  readonly recordError = computed(() => (this.isAround() ? null : this.stepError()));
  /** Why another one was not. What it was about can be gone from the page. */
  readonly aroundError = computed(() => (this.isAround() ? this.stepError() : null));
  /** What there is to know beside `stepError` when somebody or the Room was busy at the start. */
  readonly startRefusal = signal<StartRefusal | null>(null);
  /** Somebody else changed the record. It is as they left it, and nothing is saved before the person has chosen. */
  readonly conflict = signal<IepSessionRecord | null>(null);
  readonly movedOn = signal<MovedOn | null>(null);
  /** What was not saved when the session itself was lost: it is gone, or no longer for this person. */
  readonly lost = signal<LostRecord | null>(null);
  /** What was typed for questions that are asked no longer, until the person has read it. It is not saved, and the rest is. */
  readonly gone = signal<readonly AnswerOnPage[]>([]);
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
  readonly isUnsaved = computed(
    () =>
      this.isDirty() ||
      this.loose().length > 0 ||
      !!this.conflict() ||
      this.record().heldDate !== this.sendable().heldDate,
  );
  /** Nothing is recorded yet but what the start filled in. A note that waits for a result is something too. */
  readonly canUndoStart = computed(() => {
    const { sessionNote, internalNote, results, answers } = this.record();
    const session = this.session();
    return (
      session?.status === 'Draft' &&
      session.canRecord &&
      !session.files.length &&
      !Object.values(answers).some((a) => a.text?.trim()) &&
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
  /** Until the session was left open too long. */
  private endTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    const { defaultView: window } = this.document;
    fromEvent(this.document, 'visibilitychange')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        // The browser can end a page that is out of sight.
        if (this.document.visibilityState === 'hidden') void this.save();
        else if (this.session()?.runningSince) void this.look();
        else this.tryNow();
      });
    fromEvent(window!, 'online')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.tryNow());
    inject(DestroyRef).onDestroy(() => {
      this.isClosed = true;
      clearTimeout(this.timer);
      clearTimeout(this.endTimer);
    });
    effect(() => this.watchTheEnd(this.session()));
  }

  async open(id: string): Promise<void> {
    this.id = id;
    this.forget();
    this.gone.set([]);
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

  protected touched(): void {
    this.refusal.set(null);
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

  /** Only the API says that the session was left open too long, and nothing else on the page would ask. */
  private watchTheEnd(session: IepSessionRecord | null): void {
    clearTimeout(this.endTimer);
    if (this.isClosed || !session?.runningSince || session.isLeftOpenTooLong) return;
    this.endTimer = setTimeout(
      () => void this.look().then(() => this.watchTheEnd(this.session())),
      untilLeftOpen(session.runningSince, session),
    );
  }

  /**
   * Finds out how the open session is now: it can have been left open too long, or saved on another device. What is not saved is sent instead, and
   * the answer says the same. Nothing that is on the page and not saved is replaced.
   */
  private async look(): Promise<void> {
    if (this.running || this.step() || this.conflict()) return;
    if (this.failing() || (this.isDirty() && !this.refusal())) return this.save();
    const { id } = this;
    await this.run(async () => {
      try {
        const now = await firstValueFrom(this.api.session(id));
        if (this.isLeft(id)) return;
        // Something can have been tapped since it was asked for.
        if (now.canRecord && !this.isUnsaved()) this.adopt(now, this.saved());
        else this.reconcile(now);
      } catch (e) {
        // Without a connection it is asked for once more later.
        if (!this.isLeft(id) && !isAway(e as ApiError)) this.lose(e as ApiError);
      }
    });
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
    if (lost || (isMoved && !isOwn)) {
      this.movedOn.set({ session: now, from: before.status, lost });
    }
    this.reached();
    this.adopt(now, known ?? this.saved());
    return now.canRecord && this.isDirty();
  }

  /** The person did it, and only the answer did not arrive. */
  private isOwnStep(now: IepSessionRecord): boolean {
    const step = this.step();
    if (now.status === 'Planned') return step === 'undoStart' || step === 'setBack';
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
    const shown = this.session();
    const isAnother =
      now.status !== shown?.status ||
      now.isMine !== shown.isMine ||
      now.needsRecording !== shown.needsRecording;
    if (isAnother) this.badges.refresh(true);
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
    const gone = goneAnswers(before, known, theirs);
    if (gone.length) this.gone.update((all) => [...all, ...gone]);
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

  /** @param alreadyHeld It took place before, and does not run now. */
  start(alreadyHeld: boolean): Promise<boolean> {
    return this.go(
      'start',
      (session) => this.api.startSession(session, alreadyHeld),
      ({ status }) => status === 'Draft',
    );
  }

  undoStart(): Promise<boolean> {
    return this.go(
      'undoStart',
      (session) => this.api.undoSessionStart(session),
      ({ status }) => status === 'Planned',
    );
  }

  saveForLater(): Promise<boolean> {
    return this.go(
      'later',
      (session, record) => this.api.recordSession(session, toSend(record, session.board), false),
      ({ status, runningSince }) => status === 'Draft' && !runningSince && !this.isDirty(),
    );
  }

  sign(finishLater: boolean): Promise<boolean> {
    return this.go(
      'sign',
      (session, record) =>
        this.api.signSession(session, toSend(record, session.board), finishLater),
      ({ status }) => status === 'Incomplete' || status === 'Complete',
    );
  }

  complete(): Promise<boolean> {
    return this.go(
      'complete',
      (session, record) => this.api.completeSession(session, toSend(record, session.board)),
      ({ status }) => status === 'Complete',
    );
  }

  // ---- the steps around the record

  markNotHeld(reason: NotHeldReason, text: string | null): Promise<boolean> {
    return this.go(
      'notHeld',
      (session) => this.api.markNotHeld(session, reason, text),
      ({ status }) => status === 'NotHeld',
    );
  }

  setBack(): Promise<boolean> {
    return this.go(
      'setBack',
      (session) => this.api.setSessionBack(session),
      ({ status }) => status === 'Planned',
    );
  }

  /** Null for nobody. */
  setSubstitute(userId: string | null): Promise<boolean> {
    return this.go(
      'substitute',
      (session) => this.api.setSubstitute(session, userId),
      ({ substitute }) => (substitute?.id ?? null) === userId,
    );
  }

  accept(changeId: string): Promise<boolean> {
    return this.go(
      'accept',
      (session) => this.api.acceptSessionChange(session, changeId),
      this.isDecided(changeId, 'Accepted'),
    );
  }

  reject(changeId: string, reason: string): Promise<boolean> {
    return this.go(
      'reject',
      (session) => this.api.rejectSessionChange(session, changeId, reason),
      this.isDecided(changeId, 'Rejected'),
    );
  }

  setGuardianView(isHidden: boolean): Promise<boolean> {
    return this.go(
      'guardianView',
      (session) => this.api.setSessionGuardianView(session, isHidden),
      ({ isHiddenFromGuardian }) => isHiddenFromGuardian === isHidden,
    );
  }

  /** By this person. */
  private isDecided(changeId: string, status: 'Accepted' | 'Rejected') {
    return ({ changes }: IepSessionRecord): boolean =>
      changes.some(
        (c) => c.id === changeId && c.status === status && c.decidedBy?.id === this.auth.user()?.id,
      );
  }

  /**
   * Takes what an answer about the files says of them, and nothing of the record: a file is on its way for minutes, and the page saves the
   * record meanwhile. A save that was on its way too can answer with the files as they were before, so they are taken once more after it.
   */
  async takeFiles(answer: IepSessionRecord): Promise<void> {
    const take = () => {
      const { files, requiredFiles, fileRemovals } = answer;
      this.session.update((s) => s && { ...s, files, requiredFiles, fileRemovals });
      this.refusedFor.set(null);
    };
    if (this.isLeft(answer.id)) return;
    take();
    if (!this.running) return;
    while (this.running) await this.running;
    if (this.isLeft(answer.id) || !this.session()) return;
    if (this.session()!.status === answer.status) return take();
    // It was signed or completed meanwhile, which changes what is asked and who removes a file.
    try {
      this.show(await firstValueFrom(this.api.session(answer.id)));
    } catch {
      // The files are right, and only what can be done with them is as before. The API refuses what no longer can.
    }
  }

  /**
   * After something about the files whose outcome is not known.
   *
   * @returns The files as they are now. Null when nobody can tell: the next answer of the API has them.
   */
  async readFiles(): Promise<readonly SessionFile[] | null> {
    try {
      const now = await firstValueFrom(this.api.session(this.id));
      void this.takeFiles(now);
      return now.files;
    } catch {
      return null;
    }
  }

  /** Takes an answer that another part of the page got. */
  show(now: IepSessionRecord): void {
    if (now.id === this.id) this.adopt(now, this.saved());
  }

  /**
   * @param isTaken Tells of the session as it is after a refusal whether the step was taken before, and only its answer was lost.
   * @returns Whether the session is where the step leads.
   */
  private async go(
    step: SessionStep,
    call: StepCall,
    isTaken: (session: IepSessionRecord) => boolean,
  ): Promise<boolean> {
    // The held date that was refused is not signed as another one.
    const isHeldBack =
      (step === 'sign' || step === 'complete') &&
      this.record().heldDate !== this.sendable().heldDate;
    if (this.step() || !this.session() || isHeldBack) return false;
    this.step.set(step);
    this.lastStep.set(step);
    this.stepError.set(null);
    this.startRefusal.set(null);
    this.refusedFor.set(null);
    this.movedOn.set(null);
    while (this.running) await this.running;
    this.stopWaiting();
    const send = () => this.sendStep(step, call, isTaken);
    let outcome = await this.run(send);
    if (outcome === 'again') outcome = await this.run(send);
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

  private async sendStep(
    step: SessionStep,
    call: StepCall,
    isTaken: (session: IepSessionRecord) => boolean,
  ): Promise<StepOutcome> {
    if (!this.session() || this.conflict() || this.isClosed) return 'refused';
    if (step === 'undoStart' && !(await this.isCleared())) return 'refused';
    const session = this.session()!;
    const sent = this.sendable();
    const hasRecord = WITH_RECORD.has(step);
    try {
      const answer = await firstValueFrom(call(session, sent));
      if (this.isLeft(session.id)) return 'refused';
      if (hasRecord) this.take(answer, sent);
      // What was tapped meanwhile is not saved by it.
      else this.adopt(answer, this.saved());
      return 'taken';
    } catch (e) {
      if (this.isLeft(session.id)) return 'refused';
      const error = e as ApiError;
      const key = iepErrorKey(error);
      if (isAway(error)) {
        this.stepError.set('iep.record.notReached');
        if (hasRecord) {
          this.unanswered.update((all) => [...all, sent]);
          this.tryLater();
        }
        return 'refused';
      }
      if (error.code === MISSING) {
        const missing = (error.args?.['missing'] ?? []) as SessionGap[];
        await this.readAsked(session.id, missing);
        this.refusedFor.set(missing);
        return 'refused';
      }
      // Nothing is signed without a value that the person has not seen refused.
      if (hasRecord && this.isRefusedInPart(error, sent)) {
        this.stepError.set(key);
        return 'refused';
      }
      // What was sent is not right, and the session is as it was.
      if (AROUND_RECORD.has(step) && error.code === 'validation.failed') {
        this.stepError.set(key);
        return 'refused';
      }
      await this.readAgain(error);
      const now = this.session();
      if (now && !this.conflict() && !this.movedOn() && isTaken(now)) return 'taken';
      if (!this.session() || this.conflict() || this.movedOn() || this.refusal()) return 'refused';
      if (this.failing()) {
        this.stepError.set('iep.record.notReached');
        return 'refused';
      }
      // The page knew its own record again. Another day of a Planned session is for the person to see first.
      if (error.code === CONFLICT && (hasRecord || step === 'undoStart')) return 'again';
      // The page has dropped the answer. Nothing is signed before the person has seen that.
      if (error.code === QUESTION_GONE && step === 'later') return 'again';
      const refusal = startRefusalOf(error);
      this.stepError.set(refusal.key);
      if (refusal.key && isBusyCode(error.code)) {
        this.startRefusal.set({ ...refusal, key: refusal.key });
      }
      return 'refused';
    }
  }

  /** A session form or a required file came since the session was read. The page shows it, so that it can be answered or added. */
  private async readAsked(id: string, missing: readonly SessionGap[]): Promise<void> {
    const known = missingOf(this.record(), this.session());
    if (!missing.some((gap) => (gap === 'Answer' || gap === 'File') && !known.includes(gap)))
      return;
    try {
      const { questions, requiredFiles, files } = await firstValueFrom(this.api.session(id));
      if (this.isLeft(id)) return;
      this.session.update((s) => s && { ...s, questions, requiredFiles, files });
    } catch {
      // The refusal still says that something is missing.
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

  protected override forget(): void {
    super.forget();
    this.startRefusal.set(null);
    this.stopWaiting();
    this.reached();
    this.refusal.set(null);
    this.conflict.set(null);
    this.movedOn.set(null);
    this.lost.set(null);
  }

  /** The page was closed, or shows another session. */
  private isLeft(id: string): boolean {
    return this.isClosed || id !== this.id;
  }
}
