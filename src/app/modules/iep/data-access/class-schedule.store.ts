import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, BranchContextService } from '@core';
import {
  EMPTY,
  Observable,
  ReplaySubject,
  Subject,
  catchError,
  concatMap,
  defer,
  map,
  of,
  switchMap,
} from 'rxjs';
import {
  ScheduleEdit,
  ScheduleGroupSession,
  ScheduleItem,
  SchedulePlan,
  ScheduleWeek,
  ScheduleWeekPlanned,
} from './class-schedule-models';
import { SessionParts, dayListOf, inOrder, withEdit } from './class-schedule-view';
import { ClassScheduleApi } from './class-schedule.api';
import { CONFLICT, iepErrorKey } from './iep.store';

/** Another person was faster, and the week was read again. */
export const CHANGED_MEANWHILE = 'iep.classSchedule.changedMeanwhile';
const OUTDATED = new Set([CONFLICT, 'iep.class_schedule.order_outdated']);

/** The message key of any refusal here, because the calls raise no message by themselves. */
export function scheduleErrorKey(error: ApiError): string {
  if (OUTDATED.has(error.code)) return CHANGED_MEANWHILE;
  if (error.code === 'organization.branch.inactive') return 'iep.classSchedule.branchInactive';
  if (error.status === 403) return 'errors.forbidden';
  return iepErrorKey(error) ?? 'errors.unavailable';
}

/** The week that is shown: any day of it, or null for that of today. */
interface Asked {
  branchId: string;
  day: string | null;
}

/** One week of the Class Schedule, and every change of it. Provided by its page. */
@Injectable()
export class ClassScheduleStore {
  private readonly api = inject(ClassScheduleApi);
  private readonly branches = inject(BranchContextService);

  /** Null until it was read. It stays while the same week is read again. */
  readonly week = signal<ScheduleWeek | null>(null);
  readonly failed = signal(false);
  /** A message key: why the week is another one than the person saw, or why an order was not saved. */
  readonly notice = signal<string | null>(null);
  /** What the copy or the filling of this week left, until something else happens to it. */
  readonly planned = signal<Pick<ScheduleWeekPlanned, 'placed' | 'notPlaced'> | null>(null);
  readonly isBranchInactive = computed(() => this.branches.activeBranch()?.isActive === false);
  /** Whether anything can be planned at all. */
  readonly canPlan = computed(() => {
    const week = this.week();
    return !!week && !week.schedule.isOver && !this.isBranchInactive();
  });

  private asked: Asked | null = null;
  private readonly reads = new Subject<Asked | null>();
  /** One after the other, so that the last answer has the last word. They go on when the page is left. */
  private readonly writes = new Subject<Observable<unknown>>();
  /** How many writes have no answer yet, and how many had one. */
  private waiting = 0;
  private answered = 0;
  /** What was read last may lack something that was saved meanwhile. */
  private isOutdated = false;
  /** The orders that are not saved yet, by `orderKey`. */
  private readonly orders = signal<Readonly<Record<string, readonly string[]>>>({});

  constructor() {
    this.writes.pipe(concatMap((write) => write)).subscribe();
    this.reads
      .pipe(
        switchMap((asked) => {
          this.failed.set(false);
          if (!asked) return EMPTY;
          const { answered } = this;
          return this.api.week(asked.branchId, asked.day).pipe(
            map((week) => ({ week, isOld: this.waiting > 0 || this.answered !== answered })),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((read) => {
        this.failed.set(!read);
        if (!read) return;
        this.isOutdated = read.isOld;
        if (!read.isOld || !this.week()) this.week.set(read.week);
        this.readOnceSaved();
      });
  }

  /** Shows a week. @param branchId Null for none. @param day Any day of it; null for today. */
  open(branchId: string | null, day: string | null): void {
    this.asked = branchId ? { branchId, day } : null;
    this.week.set(null);
    this.notice.set(null);
    this.planned.set(null);
    this.reads.next(this.asked);
  }

  /** Reads the same week again. @param notice Why, when the person has to know. */
  refresh(notice: string | null = null): void {
    if (notice) {
      this.notice.set(notice);
      this.planned.set(null);
    }
    this.reads.next(this.asked);
  }

  item(sessionId: string): ScheduleItem | null {
    return this.week()?.items.find((i) => i.sessionId === sessionId) ?? null;
  }

  /** The list of a teacher's day, already in an order that is still to be saved. */
  dayList(teacherId: string, day: string): ScheduleItem[] {
    const list = dayListOf(this.week()?.items ?? [], teacherId, day);
    const wanted = this.orders()[orderKey(this.branchId, teacherId, day)];
    return wanted ? inOrder(list, wanted) : list;
  }

  /** @param serviceId The session service on the IEP. Its next session gets the day. */
  place(serviceId: string, day: string): Observable<ScheduleEdit> {
    const { branchId } = this;
    return this.write(
      branchId,
      () => this.api.place(branchId, serviceId, day),
      (edit) => edit.item,
    );
  }

  change(item: ScheduleItem, plan: SchedulePlan): Observable<ScheduleEdit> {
    const { branchId } = this;
    return this.write(
      branchId,
      () => this.api.change(branchId, this.newest(item), plan),
      () => item,
    );
  }

  remove(item: ScheduleItem): Observable<ScheduleEdit> {
    const { branchId } = this;
    return this.write(
      branchId,
      () => this.api.remove(branchId, this.newest(item)),
      () => item,
    );
  }

  /** Puts a session of the same day into a group with this one. */
  join(joining: ScheduleGroupSession, item: ScheduleItem): Observable<ScheduleEdit> {
    const { branchId } = this;
    return this.write(
      branchId,
      () => this.api.joinGroup(branchId, this.newest(joining), item.sessionId),
      () => partsOf(joining, item),
    );
  }

  /** Takes one of the group of this session out of it, or this session itself. */
  leave(leaving: ScheduleGroupSession, item: ScheduleItem): Observable<ScheduleEdit> {
    const { branchId } = this;
    return this.write(
      branchId,
      () => this.api.leaveGroup(branchId, this.newest(leaving)),
      () => partsOf(leaving, item),
    );
  }

  /**
   * Saves another order of a teacher's day, which shows at once. While one is on its way the next ones wait, and the last of them is
   * sent: it has the others in it.
   */
  setOrder(teacherId: string, day: string, sessionIds: readonly string[]): void {
    const { branchId } = this;
    const key = orderKey(branchId, teacherId, day);
    const isOnItsWay = key in this.orders();
    this.orders.update((orders) => ({ ...orders, [key]: sessionIds }));
    if (!isOnItsWay) this.sendOrder(branchId, teacherId, day);
  }

  /** Approves the week as it is shown. */
  approve(): Observable<ScheduleWeek> {
    const { branchId } = this;
    const { startDate } = this.week()!.schedule;
    return this.queue(
      () => this.api.approve(branchId, startDate, this.week()?.schedule.version ?? null),
      (approved) => {
        if (!this.isShown(branchId, startDate)) return;
        this.notice.set(null);
        this.planned.set(null);
        this.week.set(approved);
      },
    );
  }

  /** Makes the draft of this empty week. */
  plan(by: 'copy' | 'fill'): Observable<ScheduleWeekPlanned> {
    const { branchId } = this;
    const { startDate } = this.week()!.schedule;
    return this.queue(
      () => this.api.plan(branchId, startDate, by),
      (planned) => {
        if (!this.isShown(branchId, startDate)) return;
        this.notice.set(null);
        this.planned.set(planned);
        this.week.set(planned.week);
      },
    );
  }

  private sendOrder(branchId: string, teacherId: string, day: string): void {
    const key = orderKey(branchId, teacherId, day);
    let sent: readonly string[] = [];
    this.write(
      branchId,
      () => {
        sent = this.orders()[key];
        // The same person can have moved one here or away since. The list that is shown has it.
        const shown = branchId === this.branchId ? this.dayList(teacherId, day) : [];
        const ids = shown.length ? shown.map((i) => i.sessionId) : sent;
        return this.api.order(branchId, teacherId, day, ids);
      },
      () => null,
    ).subscribe({
      next: () => {
        if (this.orders()[key] === sent) this.dropOrder(key);
        else this.sendOrder(branchId, teacherId, day);
      },
      error: (e: ApiError) => {
        this.dropOrder(key);
        if (branchId === this.branchId) this.refresh(scheduleErrorKey(e));
      },
    });
  }

  private dropOrder(key: string): void {
    this.orders.update((orders) =>
      Object.fromEntries(Object.entries(orders).filter(([other]) => other !== key)),
    );
  }

  /** The person's own changes that were sent before this one can have given the session another version. */
  private newest<T extends Pick<ScheduleItem, 'sessionId' | 'version'>>(item: T): T | ScheduleItem {
    return this.item(item.sessionId) ?? item;
  }

  /** @param before The session as it was; null when only an order changes. */
  private write(
    branchId: string,
    send: () => Observable<ScheduleEdit>,
    before: (edit: ScheduleEdit) => SessionParts | null,
  ): Observable<ScheduleEdit> {
    return this.queue(send, (edit) => {
      if (!this.isShown(branchId, edit.schedule.startDate)) return;
      this.notice.set(null);
      this.planned.set(null);
      this.week.update((week) => {
        if (!week) return week;
        const { version } = week.schedule;
        const next = withEdit(week, edit, before(edit));
        if (edit.versionBefore === version) return next;
        // Somebody else changed the week too, and this answer does not have it. Until it is read, the version stays that of what is
        // shown: nobody approves what they did not see.
        this.isOutdated = true;
        return { ...next, schedule: { ...next.schedule, version } };
      });
    });
  }

  /** Sends once everything before it has an answer. */
  private queue<T>(send: () => Observable<T>, take: (answer: T) => void): Observable<T> {
    const result = new ReplaySubject<T>(1);
    const isAnswered = () => {
      this.waiting--;
      this.answered++;
    };
    this.waiting++;
    this.writes.next(
      defer(send).pipe(
        map((answer) => {
          isAnswered();
          take(answer);
          result.next(answer);
          result.complete();
          this.readOnceSaved();
        }),
        catchError((e: unknown) => {
          isAnswered();
          result.error(e);
          this.readOnceSaved();
          return EMPTY;
        }),
      ),
    );
    return result;
  }

  private readOnceSaved(): void {
    if (!this.isOutdated || this.waiting) return;
    this.isOutdated = false;
    this.refresh();
  }

  /** The person can have turned to another week or branch before the answer came. */
  private isShown(branchId: string, startDate: string): boolean {
    return branchId === this.branchId && this.week()?.schedule.startDate === startDate;
  }

  private get branchId(): string {
    return this.asked?.branchId ?? '';
  }
}

/** Those of a group have the same teacher. */
const partsOf = (
  { sessionId, student }: ScheduleGroupSession,
  { teacherId }: ScheduleItem,
): SessionParts => ({ sessionId, studentId: student.id, teacherId });

const orderKey = (branchId: string, teacherId: string, day: string): string =>
  `${branchId}|${teacherId}|${day}`;
