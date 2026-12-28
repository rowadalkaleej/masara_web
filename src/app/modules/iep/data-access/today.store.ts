import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NavBadgesService } from '@core';
import { Observable, Subject, catchError, forkJoin, fromEvent, map, of, switchMap } from 'rxjs';
import { IepApi } from './iep.api';
import { untilLeftOpen } from './longest-run';
import {
  IepSession,
  IepSessionRecord,
  NotHeldReason,
  SessionNeedingAction,
} from './session-models';
import { StartRefusal, groupRefusalOf, isBusyCode, startRefusalOf } from './start-refusal';
import { MyToday, SessionGroup, TodayRow } from './today-models';

const NOTHING: MyToday = {
  today: null,
  left: 0,
  rows: [],
  running: [],
  leftOpen: [],
  done: [],
};

/** What tells a row from the others: its group, or its only session. */
export const rowKey = ({ groupId, sessions }: TodayRow): string =>
  groupId ?? sessions[0].session.id;

const ofGroup = ({ id, sessions }: SessionGroup) =>
  sessions.map(({ session }) => [session.id, id] as const);

/** Sessions that are open together: one, or several of one group. */
export interface OpenTogether {
  /** Null for one alone, and when it is not known which group it is. */
  groupId: string | null;
  sessions: SessionNeedingAction[];
}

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
  /** The id of the session or the group with a step on its way. */
  readonly sending = signal<string | null>(null);
  /** Why the last step was not taken, and with which session or group. */
  readonly refusal = signal<(StartRefusal & { id: string }) | null>(null);
  /** Counts how often what other lists show of these sessions became out of date. */
  readonly outdated = signal(0);

  /** The group of each open session, null for none. The Today list does not say it. */
  private readonly groups = signal<ReadonlyMap<string, string | null>>(new Map());
  /** What the caller has running. */
  readonly running = computed((): OpenTogether | null => {
    const sessions = this.day()?.running ?? [];
    if (!sessions.length) return null;
    return { sessions, groupId: sessions.length > 1 ? this.groupOf(sessions[0]) : null };
  });
  /** What is left open too long, the sessions of a group as one. */
  readonly leftOpen = computed((): OpenTogether[] => {
    const byGroup = new Map<string, SessionNeedingAction[]>();
    for (const open of this.day()?.leftOpen ?? []) {
      const key = this.groupOf(open) ?? open.session.id;
      byGroup.set(key, [...(byGroup.get(key) ?? []), open]);
    }
    return [...byGroup.values()].map((sessions) => ({
      sessions,
      groupId: sessions.length > 1 ? this.groupOf(sessions[0]) : null,
    }));
  });

  private readonly read = new Subject<void>();
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.read
      .pipe(
        switchMap(() =>
          this.api.myToday().pipe(
            switchMap((day) => this.withGroups(day)),
            catchError(() => of(null)),
          ),
        ),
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
    const started = await this.go(session.id, this.api.startSession(session, alreadyHeld));
    if (started?.runningSince) {
      const { student, runningSince, isLeftOpenTooLong } = started;
      const running = { student, session: started, runningSince, isLeftOpenTooLong, missing: null };
      this.runs([...(this.day()?.running ?? []), running]);
    }
    return started;
  }

  /** @returns Whether its sessions run now. */
  async startGroup(groupId: string): Promise<boolean> {
    const group = await this.go(groupId, this.api.startSessionGroup(groupId), groupRefusalOf);
    if (!group) return false;
    this.groups.update((all) => new Map([...all, ...ofGroup(group)]));
    this.runs(
      group.sessions
        .filter((one) => one.runningSince && !one.isLeftOpenTooLong)
        .map((one) => ({ ...one, missing: null })),
    );
    return true;
  }

  async markNotHeld(
    session: IepSession,
    reason: NotHeldReason,
    text: string | null,
  ): Promise<boolean> {
    const marked = await this.go(session.id, this.api.markNotHeld(session, reason, text));
    if (marked) this.readAll();
    return !!marked;
  }

  private runs(running: SessionNeedingAction[]): void {
    this.day.update((day) => ({ ...(day ?? NOTHING), running }));
    this.load();
  }

  private groupOf({ session }: SessionNeedingAction): string | null {
    return this.groups().get(session.id) ?? null;
  }

  /**
   * The Today list has no group on what is open, and the week of the caller has. It is asked only when more than one is open. Without its answer
   * each of them leads to its own page.
   */
  private withGroups(day: MyToday): Observable<MyToday> {
    const open = [...day.running, ...day.leftOpen];
    const unknown = open.filter(({ session }) => !this.groups().has(session.id));
    if (open.length < 2 || !unknown.length) return of(day);
    const days = new Set(unknown.map(({ session }) => session.plannedDate ?? session.heldDate));
    return forkJoin(
      [...days].map((date) => this.api.myWeek(date).pipe(catchError(() => of(null)))),
    ).pipe(
      map((weeks) => {
        const found = weeks
          .flatMap((week) => week?.days ?? [])
          .flatMap(({ sessions }) => sessions)
          .map(({ session, groupId }) => [session.id, groupId] as const);
        this.groups.update((all) => new Map([...all, ...found]));
        return day;
      }),
    );
  }

  /** @param id Of the session, or of the group. */
  private go<T>(
    id: string,
    call: Observable<T>,
    refusalOf: typeof startRefusalOf | typeof groupRefusalOf = startRefusalOf,
  ): Promise<T | null> {
    if (this.sending()) return Promise.resolve(null);
    this.sending.set(id);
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
          const refusal = refusalOf(e);
          const key = refusal.key ?? 'iep.record.notReached';
          this.refusal.set({ ...refusal, key, id });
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
      const hasEnded = (this.day()?.running.length ?? 0) > day.running.length;
      this.day.set(day);
      this.dropRefusal(day);
      if (hasEnded) this.outdated.update((n) => n + 1);
    }
    this.readAtTheEnd();
  }

  /** Whoever was busy is free by now. The list says nothing of any other reason, nor of what is not in it. */
  private dropRefusal({ rows }: MyToday): void {
    const refusal = this.refusal();
    const now =
      rows.find((row) => rowKey(row) === refusal?.id) ??
      rows.flatMap(({ sessions }) => sessions).find(({ session }) => session.id === refusal?.id);
    if (refusal && now && isBusyCode(refusal.code) && !now.blockedBy.includes(refusal.code)) {
      this.refusal.set(null);
    }
  }

  /** After twice its length the session no longer runs. Only the API says so, and nothing else on the page would ask. */
  private readAtTheEnd(): void {
    clearTimeout(this.timer);
    const pauses = (this.day()?.running ?? []).map(({ runningSince, session }) =>
      untilLeftOpen(runningSince!, session),
    );
    if (pauses.length) this.timer = setTimeout(() => this.load(), Math.min(...pauses));
  }
}
