import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NavBadgesService } from '@core';
import { Observable, Subject, catchError, fromEvent, of, switchMap } from 'rxjs';
import { IepApi } from './iep.api';
import { untilLeftOpen } from './longest-run';
import { IepSession, IepSessionRecord, NotHeldReason } from './session-models';
import { StartRefusal, isBusyCode, startRefusalOf } from './start-refusal';
import { MyToday } from './today-models';

const NOTHING: MyToday = {
  today: null,
  left: 0,
  sessions: [],
  running: null,
  leftOpen: [],
  done: [],
};

/**
 * The day of who holds sessions: the Today list, the session that they have running, and the steps that take a Planned one out of a list.
 * Provided by each page that has one of these.
 */
@Injectable()
export class TodayStore {
  private readonly api = inject(IepApi);
  private readonly badges = inject(NavBadgesService);
  private readonly destroyRef = inject(DestroyRef);

  /** Null before it was read. It stays when a later read fails. */
  readonly day = signal<MyToday | null>(null);
  readonly failed = signal(false);
  /** The id of the session with a step on its way. */
  readonly sending = signal<string | null>(null);
  /** Why the last step was not taken, and with which session. */
  readonly refusal = signal<(StartRefusal & { id: string }) | null>(null);
  /** Counts how often what other lists show of these sessions became out of date. */
  readonly outdated = signal(0);

  private readonly read = new Subject<void>();
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.read
      .pipe(
        switchMap(() => this.api.myToday().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((day) => this.take(day));
    // It can have been started or saved on another device meanwhile.
    const document = inject(DOCUMENT);
    fromEvent(document, 'visibilitychange')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (document.visibilityState === 'visible') this.load();
      });
    this.destroyRef.onDestroy(() => clearTimeout(this.timer));
    this.load();
  }

  load(): void {
    this.read.next();
  }

  /** @returns The session as it is now: it runs, or it is entered as already held. Null when it was refused. */
  async start(session: IepSession, alreadyHeld: boolean): Promise<IepSessionRecord | null> {
    const started = await this.go(session, this.api.startSession(session, alreadyHeld));
    if (started?.runningSince) {
      const { student, runningSince, isLeftOpenTooLong } = started;
      const running = { student, session: started, runningSince, isLeftOpenTooLong, missing: null };
      this.day.update((day) => ({ ...(day ?? NOTHING), running }));
      this.load();
    }
    return started;
  }

  async markNotHeld(
    session: IepSession,
    reason: NotHeldReason,
    text: string | null,
  ): Promise<boolean> {
    const marked = await this.go(session, this.api.markNotHeld(session, reason, text));
    if (marked) this.readAll();
    return !!marked;
  }

  private go(
    session: IepSession,
    call: Observable<IepSessionRecord>,
  ): Promise<IepSessionRecord | null> {
    if (this.sending()) return Promise.resolve(null);
    this.sending.set(session.id);
    this.refusal.set(null);
    return new Promise((resolve) =>
      call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (now) => {
          this.sending.set(null);
          this.badges.refresh(true);
          resolve(now);
        },
        error: (e: ApiError) => {
          this.sending.set(null);
          const refusal = startRefusalOf(e);
          const key = refusal.key ?? 'iep.record.notReached';
          this.refusal.set({ ...refusal, key, id: session.id });
          // It was started, moved or removed meanwhile, something is busy, or only the answer was lost.
          if (e.status !== 0 && e.status < 500) this.readAll();
          resolve(null);
        },
      }),
    );
  }

  private readAll(): void {
    this.load();
    this.outdated.update((n) => n + 1);
  }

  private take(day: MyToday | null): void {
    this.failed.set(!day);
    if (day) {
      const hasEnded = !!this.day()?.running && !day.running;
      this.day.set(day);
      this.dropRefusal(day);
      if (hasEnded) this.outdated.update((n) => n + 1);
    }
    this.readAtTheEnd();
  }

  /** Whoever was busy is free by now. The list says nothing of any other reason, nor of a session that is not in it. */
  private dropRefusal({ sessions }: MyToday): void {
    const refusal = this.refusal();
    const now = sessions.find(({ session }) => session.id === refusal?.id);
    if (refusal && now && isBusyCode(refusal.code) && !now.blockedBy.includes(refusal.code)) {
      this.refusal.set(null);
    }
  }

  /** After twice its length the session no longer runs. Only the API says so, and nothing else on the page would ask. */
  private readAtTheEnd(): void {
    clearTimeout(this.timer);
    const running = this.day()?.running;
    if (!running?.runningSince) return;
    const pause = untilLeftOpen(running.runningSince, running.session);
    this.timer = setTimeout(() => this.load(), pause);
  }
}
