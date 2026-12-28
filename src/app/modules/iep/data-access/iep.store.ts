import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NotificationService } from '@core';
import { inlineApiErrorKey } from '@shared';
import { EMPTY, Observable, Subject, catchError, switchMap } from 'rxjs';
import { IepApi } from './iep.api';
import { Iep } from './models';

export const CONFLICT = 'common.concurrency_conflict';
/** The change would take away sessions that have a day, and waits for a yes. `SessionsRemoval` asks for it. */
export const REMOVES_DAYS = 'iep.sessions.removes_days';
/** The end date would move to an earlier day, and waits for a yes. `ExtendDialog` asks for it. */
export const MOVES_EARLIER = 'iep.end_date.moves_earlier';

/** What follows on a change of the IEP. */
export interface AfterSave {
  done?: () => void;
  /** Gets the message key, null when the user has been told. */
  refused: (messageKey: string | null, error: ApiError) => void;
  /** Tells of the IEP that was read again whether the form still stands. Without it, `canEdit` does. */
  stillShown?: (iep: Iep) => boolean;
  /** What the user is told when it is saved. */
  saidKey?: string;
}

/**
 * The message key of an API error on an IEP screen, or null when the error interceptor has already said all there is to
 * say. The codes of the care team belong to Diagnosis, whose texts these screens have too.
 */
export function iepErrorKey(error: { status: number; code: string }): string | null {
  if (error.code === CONFLICT) return 'iep.errors.conflict';
  return /^(iep|diagnosis)\./.test(error.code)
    ? error.code.replace('.', '.errors.')
    : inlineApiErrorKey(error);
}

/** The open IEP, and every change of it. Provided by its page. */
@Injectable()
export class IepStore {
  private readonly api = inject(IepApi);
  private readonly notifications = inject(NotificationService);

  readonly iep = signal<Iep | null>(null);
  readonly loading = signal(true);
  /** Why there is no IEP to show, or why it can no longer be changed. */
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  /** Counts how often a refusal made the IEP be read again: what was offered for it is then out of date too. */
  readonly outdated = signal(0);

  /** Counts the days of sessions that were set. They are in the history, and do not move the version of the IEP. */
  readonly dayChanges = signal(0);

  /** The IEP is laid out for paper. */
  readonly isOnPaper = signal(false);
  /** Whether anybody is asked to do something. On an IEP that ended, and on paper, nobody is. */
  readonly asksForWork = computed(() => !this.iep()?.ended && !this.isOnPaper());

  private readonly opened = new Subject<string>();
  private id = '';

  constructor() {
    this.opened
      .pipe(
        switchMap((id) =>
          this.api.iep(id).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              this.error.set(iepErrorKey(e));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((iep) => {
        this.loading.set(false);
        this.iep.set(iep);
      });
  }

  open(id: string): void {
    this.id = id;
    this.iep.set(null);
    this.error.set(null);
    this.loading.set(true);
    this.opened.next(id);
  }

  retry(): void {
    this.open(this.id);
  }

  /**
   * Reads the IEP again in place. What is typed on the page stays. The `message` stands on top of the page when the form that
   * would show it is gone: `stillShown` tells.
   */
  refresh(message: string | null = null, stillShown = (iep: Iep) => iep.canEdit): void {
    const id = this.id;
    this.api.iep(id).subscribe({
      next: (iep) => {
        if (id !== this.id) return;
        this.iep.set(iep);
        if (message && !stillShown(iep)) this.error.set(message);
        if (message) this.outdated.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        if (id !== this.id || (e.status !== 404 && e.status !== 403)) return;
        this.iep.set(null);
        this.error.set(iepErrorKey(e));
      },
    });
  }

  /**
   * Sends a change with the version of the IEP, and takes the answer. One change at a time. When the API refuses because
   * the page is out of date, the IEP is read again.
   */
  save(send: (iep: Iep) => Observable<Iep>, then: AfterSave): void {
    this.step(send, {
      ...then,
      saidKey: then.saidKey ?? 'iep.saved',
      done: (saved) => {
        this.iep.set(saved);
        then.done?.();
      },
    });
  }

  /** The same for a step after which there is no newer version of this IEP. */
  step<T>(
    send: (iep: Iep) => Observable<T>,
    then: {
      done: (answer: T) => void;
      refused: (messageKey: string | null, error: ApiError) => void;
      stillShown?: (iep: Iep) => boolean;
      saidKey: string;
    },
  ): void {
    const iep = this.iep();
    if (!iep || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    send(iep).subscribe({
      next: (answer) => {
        this.busy.set(false);
        if (iep.id !== this.id) return;
        this.notifications.success(then.saidKey);
        then.done(answer);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (iep.id !== this.id) return;
        const key = iepErrorKey(e);
        then.refused(key, e);
        // The page is not out of date: this is a question.
        if (e.code === REMOVES_DAYS || e.code === MOVES_EARLIER) return;
        if (e.code === CONFLICT || e.code.startsWith('iep.')) this.refresh(key, then.stillShown);
      },
    });
  }
}
