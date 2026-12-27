import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { ApiError, AuthService } from '@core';
import { firstValueFrom } from 'rxjs';
import { IepApi } from './iep.api';
import { CONFLICT, iepErrorKey } from './iep.store';
import { MISSING, RecordEditing, isAway } from './record-editing';
import { LostRecord, SessionRecordStore } from './session-record.store';
import { IepSessionRecord, SessionGap } from './session-models';
import {
  RecordOnPage,
  differences,
  recordKept,
  recordOf,
  sameRecord,
  toSend,
} from './session-values';

const mayChange = (s: IepSessionRecord): boolean => s.canChange || s.canPropose;

/** A change that was not sent, because the session is no longer as the page had it. */
export interface NotSent extends LostRecord {
  reason: string;
  /** Why. */
  key: string;
  /** What the session says now; null when it cannot be read any more. */
  now: RecordOnPage | null;
}

/**
 * A copy of the record of a Complete session, which a person changes with a reason. Nothing of it is saved by itself, and nothing runs.
 * Provided by the page of the session, beside the store of the session itself.
 */
@Injectable()
export class SessionChangeStore extends RecordEditing {
  private readonly api = inject(IepApi);
  private readonly auth = inject(AuthService);
  private readonly records = inject(SessionRecordStore);

  readonly board = computed(() => this.session()?.board ?? []);
  /** Why it is changed, as it is typed. The sheet comes and goes, and this stays with the copy. */
  readonly reason = signal('');
  readonly step = signal<'send' | null>(null);
  readonly isHeld = computed(() => !!this.step());
  readonly isOpen = computed(() => !!this.session());
  /** What was recorded, which counts until the change does. */
  readonly before = this.saved.asReadonly();
  /** In how many things the copy says something else. */
  readonly count = computed(() => {
    const { details, objectives } = differences(this.record(), this.saved());
    return details.length + objectives.length;
  });
  /** A Supervisor has to decide on it. */
  readonly isProposal = computed(() => !this.session()?.canChange);
  readonly isUnsent = computed(
    () => this.isOpen() && (this.count() > 0 || this.loose().length > 0 || !!this.reason().trim()),
  );
  /** It stays while the person tries again, until the change is sent, they put it away or the page shows another session. */
  readonly notSent = signal<NotSent | null>(null);

  private isClosed = false;

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => (this.isClosed = true));
  }

  protected touched(): void {
    // Nothing follows by itself.
  }

  /** Makes the copy. The cards say themselves which results can be changed, also of an objective that was Mastered or Stopped since. */
  open(): void {
    const session = this.records.session();
    if (!session || !mayChange(session)) return;
    this.forget();
    this.saved.set(recordOf(session));
    this.record.set(recordOf(session));
    this.session.set(session);
  }

  /** Lets go of the copy. */
  close(): void {
    this.forget();
    this.session.set(null);
  }

  /** The page shows another session. */
  leave(): void {
    this.close();
    this.notSent.set(null);
  }

  protected override forget(): void {
    super.forget();
    this.reason.set('');
  }

  /** @returns Whether it was changed or proposed. */
  async send(): Promise<boolean> {
    const session = this.session();
    if (!session || this.step()) return false;
    this.step.set('send');
    this.stepError.set(null);
    this.refusedFor.set(null);
    const isTaken = await this.sendOnce(session);
    this.step.set(null);
    return isTaken;
  }

  private async sendOnce(session: IepSessionRecord): Promise<boolean> {
    const sent = this.record();
    const reason = this.reason().trim();
    try {
      const answer = await firstValueFrom(
        this.api.changeSession(session, toSend(sent, this.board()), reason),
      );
      if (this.isLeft(session)) return false;
      this.take(answer);
      return true;
    } catch (e) {
      if (this.isLeft(session)) return false;
      const error = e as ApiError;
      const key = iepErrorKey(error);
      if (isAway(error)) this.stepError.set('iep.record.notReached');
      else if (error.code === MISSING) {
        this.refusedFor.set((error.args?.['missing'] ?? []) as SessionGap[]);
      } else if (this.isRefusedInPart(error, sent) || error.status === 400) {
        this.stepError.set(key ?? 'errors.unavailable');
      } else return this.readAgain(session, reason, error);
      return false;
    }
  }

  /**
   * The session is no longer as the page has it. While it can still be changed and nobody changed what is recorded, the copy stays and
   * can be sent again. Otherwise it goes, and what was entered stays to be read.
   *
   * @returns Whether it was sent before, and only the answer was lost.
   */
  private async readAgain(
    session: IepSessionRecord,
    reason: string,
    error: ApiError,
  ): Promise<boolean> {
    const isConflict = error.code === CONFLICT;
    const key = isConflict ? 'iep.sessions.conflict' : iepErrorKey(error);
    let now: IepSessionRecord;
    try {
      now = await firstValueFrom(this.api.session(session.id));
    } catch (e) {
      if (this.isLeft(session)) return false;
      if (isAway(e as ApiError)) {
        this.stepError.set('iep.record.notReached');
        return false;
      }
      this.keep(reason, iepErrorKey(e as ApiError) ?? 'iep.errors.sessions.not_found', null);
      // The page says that it is gone.
      this.records.retry();
      return false;
    }
    if (this.isLeft(session)) return false;
    if (this.isOwn(now, session, reason)) {
      this.take(now);
      return true;
    }
    if (mayChange(now) && sameRecord(recordOf(now), this.saved())) {
      this.session.set(now);
      this.records.show(now);
      this.stepError.set(key ?? 'errors.unavailable');
      return false;
    }
    // Another code says more than that somebody was faster.
    const ended = now.iep.status === 'Active' ? null : 'iep.record.moved.ended';
    const waits = now.hasWaitingChange ? 'iep.errors.session_changes.waiting' : null;
    this.keep(reason, ended ?? waits ?? key ?? 'iep.sessions.conflict', recordOf(now));
    this.records.show(now);
    return false;
  }

  /** The newest change is the one that was sent, and it was not there before. */
  private isOwn(now: IepSessionRecord, before: IepSessionRecord, reason: string): boolean {
    const [newest] = now.changes;
    return (
      !!newest &&
      before.changes.every((c) => c.id !== newest.id) &&
      newest.by.id === this.auth.user()?.id &&
      newest.reason === reason &&
      sameRecord(recordKept(newest.after), this.record())
    );
  }

  private take(now: IepSessionRecord): void {
    this.close();
    this.notSent.set(null);
    this.records.show(now);
  }

  private keep(reason: string, key: string, now: RecordOnPage | null): void {
    const [page, saved, board] = [this.record(), this.saved(), this.board()];
    this.close();
    this.notSent.set({ page, saved, board, reason, key, now });
  }

  /** The page was closed, or shows another session. */
  private isLeft(session: IepSessionRecord): boolean {
    return this.isClosed || this.session()?.id !== session.id;
  }
}
