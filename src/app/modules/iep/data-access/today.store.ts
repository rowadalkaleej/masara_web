import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NavBadgesService } from '@core';
import { Observable, Subject, catchError, fromEvent, of, switchMap } from 'rxjs';
import { IepApi } from './iep.api';
import { CONFLICT, iepErrorKey } from './iep.store';
import { IepSession, IepSessionRecord, NotHeldReason } from './session-models';
import { StartRefusal, busyRefusalOf } from './start-refusal';
import { MyToday } from './today-models';

/** The least time before the day is read again by itself, for a clock that differs from that of the API. */
const SOON = 30_000;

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
  readonly busy = signal<string | null>(null);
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
      const { student, runningSince, isOpenTooLong } = started;
      const running = { student, session: started, runningSince, isOpenTooLong, missing: null };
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
    if (this.busy()) return Promise.resolve(null);
    this.busy.set(session.id);
    this.refusal.set(null);
    return new Promise((resolve) =>
      call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (now) => {
          this.busy.set(null);
          this.badges.refresh(true);
          resolve(now);
        },
        error: (e: ApiError) => {
          this.busy.set(null);
          this.refusal.set({ id: session.id, ...refusalOf(e) });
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
      if (hasEnded) this.outdated.update((n) => n + 1);
    }
    this.readAtTheEnd();
  }

  /** After twice its length the session no longer runs. Only the API says so, and nothing else on the page would ask. */
  private readAtTheEnd(): void {
    clearTimeout(this.timer);
    const running = this.day()?.running;
    if (!running?.runningSince) return;
    const end = Date.parse(running.runningSince) + 2 * running.session.minutes * 60_000;
    this.timer = setTimeout(() => this.load(), Math.max(end - Date.now(), SOON));
  }
}

function refusalOf(error: ApiError): StartRefusal {
  const key =
    error.code === CONFLICT
      ? 'iep.sessions.conflict'
      : (iepErrorKey(error) ?? 'iep.record.notReached');
  return busyRefusalOf(error) ?? { key, roomName: null, runningSessionId: null };
}
