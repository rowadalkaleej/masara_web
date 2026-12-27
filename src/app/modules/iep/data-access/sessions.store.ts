import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NotificationService } from '@core';
import { Subject, Subscription, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { addDays } from '../ui/day-text';
import { IepApi } from './iep.api';
import { CONFLICT, IepStore, iepErrorKey } from './iep.store';
import { IepSession, IepSessionWeek } from './session-models';

const PAGE_SIZE = 20;
/** Refusals of the day itself. They stand at its field. */
const OF_THE_DAY = new Set(
  ['day_past', 'day_after_end', 'no_school_day', 'day_off'].map((code) => `iep.sessions.${code}`),
);
/** The IEP can no longer be changed, or not by this person. */
const OF_THE_IEP = new Set(['iep.ieps.not_open', 'iep.ieps.supervisor_only']);

/** A session stands in the week, or in the list of those without a day. */
export type SessionPlace = 'week' | 'list';

/** The sessions of one service that have no day. */
export interface UndatedList {
  isOpen: boolean;
  /** Null before they were read. */
  items: readonly IepSession[] | null;
  total: number;
  /** How many pages are shown. */
  pages: number;
  loading: boolean;
  failed: boolean;
}
const CLOSED: UndatedList = {
  isOpen: false,
  items: null,
  total: 0,
  pages: 1,
  loading: false,
  failed: false,
};

/** Why the day of a session was not saved. */
interface Refusal {
  session: IepSession;
  place: SessionPlace;
  key: string;
}

/** The sessions of the open IEP: the week that is shown, and those without a day. Provided by their card. */
@Injectable()
export class SessionsStore {
  private readonly api = inject(IepApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ieps = inject(IepStore);
  private readonly notifications = inject(NotificationService);

  /** The last one read. It stays while another one is read. */
  readonly week = signal<IepSessionWeek | null>(null);
  readonly failed = signal(false);
  readonly busy = signal(false);
  /** By the id of the service. */
  private readonly lists = signal<Readonly<Record<string, UndatedList>>>({});
  readonly refusal = signal<Refusal | null>(null);

  /** The last day that a new day of a session can be. */
  readonly lastDay = computed(() => {
    const iep = this.ieps.iep();
    return iep?.endDate ? addDays(iep.endDate, iep.settings.graceDays) : null;
  });
  /** The week before this one was over when the IEP began. */
  readonly isFirst = computed(() => {
    const end = this.week()?.endDate;
    const start = this.ieps.iep()?.startDate;
    return !end || !start || addDays(end, -7) < start;
  });
  readonly isLast = computed(() => {
    const end = this.week()?.endDate;
    const last = this.lastDay();
    return !end || !last || (end >= last && !this.hasLater());
  });
  /** The week that the API gives for today. */
  readonly thisWeek = signal<IepSessionWeek | null>(null);
  readonly isThisWeek = computed(() => this.week()?.startDate === this.thisWeek()?.startDate);
  /** The place of the session that was refused is gone, so the card says why. */
  readonly refusalWithoutPlace = computed(() => {
    const refusal = this.refusal();
    if (!refusal) return null;
    const { session, place, key } = refusal;
    const there =
      place === 'week'
        ? this.week()?.days.flatMap((d) => d.sessions)
        : this.listOf(session.sessionServiceId).items;
    return there?.some((s) => s.id === session.id) ? null : key;
  });

  private readonly asked = new Subject<string | null>();
  /** A day of the week that was asked for last; null for that of today. */
  private wanted: string | null = null;
  /** A session can have a day after the last one that is allowed now: the end date or the grace period was later before. */
  private readonly hasLater = signal(false);
  private lookingAhead?: Subscription;
  private readonly reading = new Map<string, Subscription>();

  constructor() {
    this.asked
      .pipe(
        switchMap((day) => {
          this.failed.set(false);
          return this.api.sessionWeek(this.iepId, day).pipe(
            map((week) => ({ day, week })),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((answer) => {
        this.failed.set(!answer);
        if (!answer) return;
        const { day, week } = answer;
        this.week.set(week);
        this.wanted = week.startDate;
        if (day === null) this.thisWeek.set(week);
        this.lookAhead(week);
      });
  }

  listOf(serviceId: string): UndatedList {
    return this.lists()[serviceId] ?? CLOSED;
  }

  /** The week before or after the one that is shown. */
  turn(weeks: 1 | -1): void {
    const start = this.week()?.startDate;
    if (start && !(weeks < 0 ? this.isFirst() : this.isLast()))
      this.show(addDays(start, 7 * weeks));
  }

  /** @param day Null for today. */
  show(day: string | null): void {
    this.refusal.set(null);
    this.wanted = day;
    this.asked.next(day);
  }

  /** The week and the open lists once more. */
  reload(): void {
    this.asked.next(this.wanted);
    for (const [id, list] of Object.entries(this.lists())) if (list.isOpen) this.read(id);
  }

  toggle(serviceId: string): void {
    this.refusal.set(null);
    const { isOpen } = this.listOf(serviceId);
    this.change(serviceId, isOpen ? CLOSED : { isOpen: true });
    if (!isOpen) this.read(serviceId);
  }

  more(serviceId: string): void {
    this.change(serviceId, { pages: this.listOf(serviceId).pages + 1 });
    this.read(serviceId);
  }

  /** All the pages that are shown, because each day that is set moves the later ones up. */
  read(serviceId: string): void {
    this.reading.get(serviceId)?.unsubscribe();
    this.change(serviceId, { loading: true, failed: false });
    const pages = Array.from({ length: this.listOf(serviceId).pages }, (_, i) =>
      this.api.undatedSessions(this.iepId, serviceId, i + 1, PAGE_SIZE),
    );
    this.reading.set(
      serviceId,
      forkJoin(pages)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (answers) => {
            // One can be on two pages when somebody set a day between the two answers.
            const items = new Map(answers.flatMap((a) => a.items).map((s) => [s.id, s]));
            const total = answers[0].totalCount;
            this.change(serviceId, { items: [...items.values()], total, loading: false });
          },
          error: () => this.change(serviceId, { loading: false, failed: true }),
        }),
    );
  }

  /**
   * Sets the day of a session, or takes it away with null. The version of the IEP does not move. `saved` is told before the
   * session leaves its place, and `refusedDay` of a day that it cannot have. Every other refusal is in `refusal`.
   */
  setDay(
    session: IepSession,
    place: SessionPlace,
    day: string | null,
    then: { saved: (session: IepSession) => void; refusedDay: (error: ApiError) => void },
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.refusal.set(null);
    this.api
      .setPlannedDate(session, day)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.busy.set(false);
          then.saved(saved);
          this.move(session, saved);
          this.reload();
        },
        error: (e: ApiError) => {
          this.busy.set(false);
          if (OF_THE_DAY.has(e.code)) {
            then.refusedDay(e);
            return;
          }
          const key = e.code === CONFLICT ? 'iep.sessions.conflict' : iepErrorKey(e);
          if (OF_THE_IEP.has(e.code)) this.ieps.refresh(key, () => false);
          else if (key) this.refusal.set({ session, place, key });
          if (e.code === CONFLICT || e.code.startsWith('iep.')) this.reload();
        },
      });
  }

  /** What the user is told when a day was saved. */
  say(key: string, params: Record<string, unknown>): void {
    this.notifications.success(key, params);
  }

  /** Shows the session where it belongs now. What is read again right after it has the last word. */
  private move(before: IepSession, after: IepSession): void {
    const more = Number(!!after.plannedDate) - Number(!!before.plannedDate);
    this.week.update(
      (week) =>
        week && {
          ...week,
          days: week.days.map((day) => {
            const others = day.sessions.filter((s) => s.id !== after.id);
            return {
              ...day,
              sessions: day.date === after.plannedDate ? [...others, after] : others,
            };
          }),
          services: week.services.map((s) =>
            s.id === after.sessionServiceId
              ? { ...s, withDay: s.withDay + more, withoutDay: s.withoutDay - more }
              : s,
          ),
        },
    );
    const { items, total } = this.listOf(after.sessionServiceId);
    if (!items || !after.plannedDate) return;
    const left = items.filter((s) => s.id !== after.id);
    this.change(after.sessionServiceId, {
      items: left,
      total: total - (items.length - left.length),
    });
  }

  /** Whether the last week that the end of the IEP gives is really the last one. It is asked only when a day is unaccounted for. */
  private lookAhead({ startDate, endDate, days, services }: IepSessionWeek): void {
    this.lookingAhead?.unsubscribe();
    this.hasLater.set(false);
    const last = this.lastDay();
    const shown = days.reduce((n, d) => n + d.sessions.length, 0);
    const withDay = services.reduce((n, s) => n + s.withDay, 0);
    if (!startDate || !endDate || !last || endDate < last || withDay <= shown) return;
    this.lookingAhead = this.api
      .sessionWeek(this.iepId, addDays(startDate, 7), true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (next) => this.hasLater.set((next.startDate ?? '') > startDate),
        error: () => undefined,
      });
  }

  private change(serviceId: string, list: Partial<UndatedList>): void {
    this.lists.update((lists) => ({
      ...lists,
      [serviceId]: { ...(lists[serviceId] ?? CLOSED), ...list },
    }));
  }

  private get iepId(): string {
    return this.ieps.iep()!.id;
  }
}
