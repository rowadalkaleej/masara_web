import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { ApiError, BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, Loaded, LocalNamePipe } from '@shared';
import { Observable } from 'rxjs';
import { ScheduleRefusal } from '../data-access/class-schedule-models';
import { CHANGED_MEANWHILE, scheduleErrorKey } from '../data-access/class-schedule.store';
import { addDays } from '../data-access/days';
import { IepApi } from '../data-access/iep.api';
import {
  ReschedulingChoice,
  ReschedulingItem,
  ReschedulingTeacher,
} from '../data-access/rescheduling-models';
import { ReschedulingApi } from '../data-access/rescheduling.api';
import { NotHeldReason } from '../data-access/session-models';
import { NotHeldForm, NotHeldStep } from '../feature-session/not-held-form';
import { IepDayPipe } from '../ui/day-text';
import { IepIsolatedPipe, IepPersonPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { IepRefusalParamsPipe } from '../ui/session-text';
import { OneAtATime } from './one-at-a-time';
import { ReschedulingReasons } from './rescheduling-reasons';
import { DayOption, ScheduleDays } from './schedule-days';
import { whyKey } from './schedule-ui';

const ROOM_FULL = 'iep.sessions.room_full';
const DAY_PAST = 'iep.sessions.day_past';

/** The session that is shown, with its number among all that this dialog goes through. */
interface Shown {
  item: ReschedulingItem;
  at: number;
  total: number;
}

interface Refusal {
  key: string;
  args?: Record<string, unknown>;
}

/**
 * Goes through the sessions that need rescheduling, one at a time: somebody else on the same day, another day, or Not held. Each tap on
 * a person or a day is saved at once. When who holds it no longer works with the student, the days are for whom the user chooses. One
 * that is passed over keeps its day and stays in the list. The data is the id of the session to begin with, or null.
 */
@Component({
  selector: 'app-reschedule-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    IepRefusalParamsPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatRadioButton,
    MatRadioGroup,
    NotHeldForm,
    ReschedulingReasons,
    RouterLink,
    ScheduleDays,
    TranslocoPipe,
  ],
  providers: [{ provide: NotHeldStep, useExisting: forwardRef(() => RescheduleDialog) }],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ 'iep.rescheduling.title' | transloco }}
    </h2>
    <mat-dialog-content>
      @if (refusal(); as r) {
        <div class="alert alert-danger" role="alert">
          {{ r.key | transloco: (r | iepRefusalParams) }}
        </div>
      }
      @if (list.failed()) {
        <app-load-failed #now tabindex="-1" (retry)="retry()" />
      } @else if (shown(); as s) {
        <p class="muted">
          {{ 'iep.classSchedule.remaining.progress' | transloco: { at: s.at, total: s.total } }}
        </p>
        <h3 #now tabindex="-1">
          <bdi>{{ s.item.student | iepStudentName }}</bdi>
        </h3>
        <p>
          <strong>{{ s.item.service | localName }}</strong> ·
          <bdi>{{ s.item.teacher | iepPerson }}</bdi> · {{ s.item.minutes | iepMinutes }} ·
          {{ s.item.day | iepDay: 'dayAndMonth' }}
        </p>
        <app-rescheduling-reasons [item]="s.item" />
        @if (needsProvider()) {
          <p>
            {{ 'iep.rescheduling.giveService' | transloco }}
            <a [routerLink]="['/iep/ieps', s.item.iepId]">{{
              'iep.rescheduling.toIep' | transloco
            }}</a>
          </p>
        }
        @if (isMarking()) {
          <app-not-held-form (closed)="isMarking.set(false)" />
        } @else if (choice.value(); as c) {
          @if (c.teachers.length) {
            <h4>{{ 'iep.rescheduling.sameDay' | transloco }}</h4>
            <ul class="people">
              @for (who of c.teachers; track who.person.id) {
                <li>
                  <button
                    matButton="outlined"
                    type="button"
                    [disabled]="!!who.refusal || isBusy()"
                    (click)="setTeacher(who)"
                  >
                    <bdi>{{ who.person | iepPerson }}</bdi>
                  </button>
                  @if (who.isProvider) {
                    <small>{{ 'iep.rescheduling.provider' | transloco }}</small>
                  }
                  @if (who.refusal; as why) {
                    <small>{{ whyOf(why) | transloco }}</small>
                  }
                </li>
              }
            </ul>
          }
          <h4>{{ 'iep.rescheduling.anotherDay' | transloco }}</h4>
          @if (c.holders.length) {
            <p id="who-holds-it">{{ 'iep.rescheduling.whoHoldsIt' | transloco }}</p>
            <mat-radio-group
              aria-labelledby="who-holds-it"
              [value]="c.holderId"
              [disabled]="!!step()"
              (change)="setHolder($event.value)"
            >
              @for (person of c.holders; track person.id) {
                <mat-radio-button [value]="person.id"
                  ><bdi>{{ person | iepPerson }}</bdi></mat-radio-button
                >
              }
            </mat-radio-group>
          }
          <div class="week">
            <span aria-live="polite">{{
              'iep.sessions.week.dates'
                | transloco
                  : {
                      start: (c.startDate | appDate | iepIsolated),
                      end: (c.endDate | appDate | iepIsolated),
                    }
            }}</span>
            <button
              matButton
              disabledInteractive
              type="button"
              [disabled]="isFirstWeek() || isBusy()"
              [attr.aria-describedby]="isFirstWeek() ? 'first-week' : null"
              (click)="turn(-7)"
            >
              {{ 'iep.sessions.week.previous' | transloco }}
            </button>
            <button
              matButton
              disabledInteractive
              type="button"
              [disabled]="isBusy()"
              (click)="turn(7)"
            >
              {{ 'iep.sessions.week.next' | transloco }}
            </button>
            @if (isFirstWeek()) {
              <small id="first-week">{{ 'iep.rescheduling.firstWeek' | transloco }}</small>
            }
          </div>
          @if (c.suggestedDay; as day) {
            <p>
              {{
                'iep.classSchedule.remaining.suggested'
                  | transloco: { day: (day | iepDay: 'dayAndMonth' | iepIsolated) }
              }}
            </p>
          }
          <app-schedule-days [days]="days()" [disabled]="isBusy()" (picked)="setDay($event)" />
          <button matButton="outlined" type="button" [disabled]="isBusy()" (click)="mark()">
            {{ 'iep.rescheduling.notHeld' | transloco }}
          </button>
        } @else if (choice.failed()) {
          <app-load-failed (retry)="choice.reload()" />
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      } @else if (list.value(); as left) {
        <p #now tabindex="-1">
          {{
            (left.length ? 'iep.rescheduling.someLeft' : 'iep.rescheduling.noneLeft') | transloco
          }}
        </p>
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" class="close" mat-dialog-close [disabled]="!!step()">
        {{ 'common.close' | transloco }}
      </button>
      @if (!list.failed() && shown(); as s) {
        <button
          matButton="outlined"
          disabledInteractive
          type="button"
          [disabled]="isBusy()"
          (click)="leave(s.item)"
        >
          {{ 'iep.rescheduling.leave' | transloco }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
      overflow-wrap: anywhere;
    }
    h4 {
      margin: 16px 0 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 700;
    }
    .people {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .people li {
      display: grid;
    }
    small {
      font-size: 12px;
      line-height: 18px;
    }
    .week {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 8px;
    }
    mat-radio-group {
      display: flex;
      flex-wrap: wrap;
      gap: 0 8px;
    }
    app-schedule-days {
      display: block;
      margin-block: 8px;
    }
    mat-dialog-actions {
      flex-wrap: wrap;
      gap: 8px;
    }
    .close {
      margin-inline-end: auto;
    }
  `,
})
export class RescheduleDialog implements NotHeldStep {
  private readonly api = inject(ReschedulingApi);
  private readonly branchId = inject(BranchContextService).activeBranchId()!;
  private readonly ref = inject<MatDialogRef<RescheduleDialog>>(MatDialogRef);
  private readonly sessions = inject(IepApi);
  /** What is shown now: the name of the student, or the end. */
  private readonly now = viewChild<string, ElementRef<HTMLElement>>('now', { read: ElementRef });

  protected readonly list = new Loaded<ReschedulingItem[]>(
    () => this.api.list(this.branchId),
    () => this.next(),
  );
  private readonly steps = new OneAtATime(this.now, this.list.failed);
  /** Null before the first answer, and at the end. */
  protected readonly shown = signal<Shown | null>(null);
  /** Any day of the week to choose from; null for that of the session. */
  private readonly week = signal<string | null>(null);
  /** Who was chosen to hold it on another day; null for nobody. */
  private readonly holderId = signal<string | null>(null);
  protected readonly choice = new Loaded<ReschedulingChoice>(
    () => {
      const item = this.shown()?.item;
      if (!item) return null;
      return this.api.choice(this.branchId, item.sessionId, this.week(), this.holderId());
    },
    ({ holderId }) => {
      if (!this.holderId()) this.needsProvider.set(!holderId);
    },
  );
  /** The provider no longer works with the student, so all sessions of the service need somebody else. */
  protected readonly needsProvider = signal(false);
  /** What is being saved. */
  readonly step = signal<string | null>(null);
  protected readonly refusal = signal<Refusal | null>(null);
  /** The form for Not held is open. */
  protected readonly isMarking = signal(false);
  /** The session to show next, as long as it is in the list. */
  private wanted = inject<string | null>(MAT_DIALOG_DATA);
  private readonly passed = new Set<string>();
  private decided = 0;

  /** What is offered is out of date until it was read again. */
  protected readonly isBusy = computed(
    () => !!this.step() || this.list.loading() || this.choice.loading(),
  );
  /** Nothing before it can be chosen: its first day has passed. */
  protected readonly isFirstWeek = computed(
    () => this.choice.value()?.days[0]?.refusal?.code === DAY_PAST,
  );
  protected readonly days = computed((): DayOption[] => {
    const own = this.shown()?.item.day;
    return (this.choice.value()?.days ?? []).map(({ date, refusal, fullRoomIds }) => ({
      date,
      isDisabled: !!refusal || date === own,
      why: refusal ? this.whyOf(refusal) : date === own ? 'iep.rescheduling.ownDay' : null,
      fullRoomIds,
    }));
  });

  constructor() {
    this.list.reload();
  }

  /** The Room goes along to another day, so here it can be the reason. */
  protected whyOf({ code }: ScheduleRefusal): string {
    return code === ROOM_FULL ? 'iep.rescheduling.roomFull' : whyKey(code);
  }

  protected retry(): void {
    this.steps.start();
    this.list.reload();
  }

  /** The buttons keep the focus while they are off, so a press can still come. */
  protected turn(days: number): void {
    if (this.isBusy() || (days < 0 && this.isFirstWeek())) return;
    const { startDate } = this.choice.value()!;
    this.week.set(addDays(startDate, days));
    this.choice.reload();
  }

  protected setHolder(userId: string): void {
    this.holderId.set(userId);
    this.week.set(this.choice.value()!.startDate);
    this.choice.reload();
  }

  protected mark(): void {
    this.refusal.set(null);
    this.isMarking.set(true);
  }

  protected leave({ sessionId }: ReschedulingItem): void {
    if (this.isBusy()) return;
    this.passed.add(sessionId);
    this.refusal.set(null);
    this.steps.start();
    this.next();
  }

  protected setTeacher({ person, isProvider }: ReschedulingTeacher): void {
    const substituteId = isProvider ? null : person.id;
    void this.decide('teacher', (session) => this.sessions.setSubstitute(session, substituteId));
  }

  protected setDay(day: string): void {
    const { holders, holderId } = this.choice.value()!;
    const holder = holders.length ? holderId : null;
    void this.decide('day', (session) => this.sessions.setPlannedDate(session, day, true, holder));
  }

  markNotHeld(reason: NotHeldReason, text: string | null): Promise<boolean> {
    return this.decide('notHeld', (session) => this.sessions.markNotHeld(session, reason, text));
  }

  /** @returns Whether it was saved. */
  private decide(
    step: string,
    send: (session: { id: string; version: number }) => Observable<unknown>,
  ): Promise<boolean> {
    const item = this.shown()?.item;
    if (!item || this.isBusy()) return Promise.resolve(false);
    this.step.set(step);
    this.ref.disableClose = true;
    this.refusal.set(null);
    this.steps.start();
    return new Promise((resolve) => {
      const done = (isSaved: boolean) => {
        this.step.set(null);
        this.ref.disableClose = false;
        // After a refusal the same session is offered anew. After a decision too, when it has another reason that still stands.
        this.wanted = item.sessionId;
        this.list.reload();
        resolve(isSaved);
      };
      send({ id: item.sessionId, version: item.version }).subscribe({
        next: () => {
          this.decided++;
          done(true);
        },
        error: (e: ApiError) => {
          this.refusal.set({ key: scheduleErrorKey(e), args: e.args });
          done(false);
        },
      });
    });
  }

  /** Shows the wanted session, or else the first one that was not passed over, or the end. */
  private next(): void {
    const open = (this.list.value() ?? []).filter((i) => !this.passed.has(i.sessionId));
    const item = open.find((i) => i.sessionId === this.wanted) ?? open[0];
    if (this.refusal() && item?.sessionId !== this.wanted) {
      // Somebody else decided on that one, so what was said of it would now stand at another student.
      this.refusal.set({ key: CHANGED_MEANWHILE });
    }
    const before = this.decided + this.passed.size;
    this.week.set(null);
    this.holderId.set(null);
    this.needsProvider.set(false);
    this.isMarking.set(false);
    const shown = item ? { item, at: before + 1, total: before + open.length } : null;
    this.shown.set(shown);
    if (shown) {
      this.choice.value.set(null);
      this.choice.reload();
      this.steps.announce(shown.item.student, shown.item.service, shown.at, shown.total);
    }
    this.steps.focus();
  }
}
