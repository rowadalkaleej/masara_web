import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  Loaded,
  Skeleton,
  TextLangDirective,
  LocalPairPipe,
} from '@shared';
import { ScheduleMonth } from '../data-access/class-schedule-models';
import { ClassScheduleApi } from '../data-access/class-schedule.api';
import { addDays } from '../data-access/days';
import { IepCountPipe } from '../ui/count-text';
import { IepDayPipe } from '../ui/day-text';
import { IepIsolatedPipe } from '../ui/iep-ui';
import { OpensOnToday, SCHEDULE_TABLE_STYLES, ScheduleStateTag } from './schedule-ui';

/** The address of the week that has this day. */
const toWeek = (day: string) => ({ week: day, view: null, month: null });

/** A row for each week, whose seven days end with its last school day, and a column for each day of the week that has school. */
function rowsOf({ days, weeks }: ScheduleMonth) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const rows = weeks.map((week) => ({
    week,
    link: toWeek(week.startDate),
    days: Array.from({ length: 7 }, (_, at) => {
      const date = addDays(week.endDate, at - 6);
      return { date, link: toWeek(date), day: byDate.get(date) ?? null };
    }),
  }));
  const isShown = (at: number) =>
    rows.some(({ days: ofWeek }) => {
      const day = ofWeek[at].day;
      return !!day && (day.isSchoolDay || day.sessions > 0);
    });
  const columns = [0, 1, 2, 3, 4, 5, 6].filter(isShown);
  return rows.map((row) => ({ ...row, days: columns.map((at) => row.days[at]) }));
}

/** The approved weeks as one calendar, by month: each day with its sessions in force, and each week with where it stands. */
@Component({
  selector: 'app-schedule-month',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LocalPairPipe,
    AppDatePipe,
    IepCountPipe,
    IepDayPipe,
    IepIsolatedPipe,
    LoadFailed,
    OpensOnToday,
    RouterLink,
    ScheduleStateTag,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    @if (shown.failed()) {
      <app-load-failed (retry)="shown.reload()" />
    } @else if (rows(); as weeks) {
      <div class="scroll" [appOpensOnToday]="today()" [days]="columns()">
        <table>
          <caption class="cdk-visually-hidden">
            {{
              'iep.classSchedule.title' | transloco
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ 'iep.classSchedule.month.week' | transloco }}</th>
              @for (d of weeks[0]?.days; track d.date) {
                <th scope="col">{{ d.date | iepDay: 'dayOfWeek' }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of weeks; track row.week.startDate) {
              <tr>
                <th scope="row">
                  <a [routerLink]="[]" [queryParams]="row.link" queryParamsHandling="merge">{{
                    'iep.classSchedule.month.open'
                      | transloco
                        : {
                            start: (row.week.startDate | appDate | iepIsolated),
                            end: (row.week.endDate | appDate | iepIsolated),
                          }
                  }}</a>
                  <app-schedule-state [state]="row.week.state" />
                  @if (row.week.draftPlaces) {
                    <span class="note">{{
                      row.week.draftPlaces | iepCount: 'iep.classSchedule.month.draft'
                    }}</span>
                  }
                  @if (row.week.isOver) {
                    <span class="note">{{ 'iep.classSchedule.month.isOver' | transloco }}</span>
                  }
                </th>
                @for (d of row.days; track d.date) {
                  <td [class.closed]="!d.day?.isSchoolDay || d.day?.dayOffNameAr">
                    @if (d.day; as day) {
                      @let sessions = day.sessions | iepCount: 'iep.sessionCount';
                      <a
                        class="day"
                        [routerLink]="[]"
                        [queryParams]="d.link"
                        queryParamsHandling="merge"
                        [attr.aria-current]="day.date === shown.value()?.today ? 'date' : null"
                        [attr.aria-label]="
                          'iep.classSchedule.month.day'
                            | transloco
                              : {
                                  day: (day.date | iepDay: 'dayAndMonth'),
                                  sessions: day.dayOffNameAr
                                    ? ('iep.classSchedule.cell.also'
                                      | transloco
                                        : { label: sessions, more: (day | localPair: 'dayOff') })
                                    : sessions,
                                }
                        "
                      >
                        <span class="date">{{ day.date | iepDay: 'shortDay' }}</span>
                        @if (day.sessions) {
                          <strong>{{ day.sessions | iepCount: 'iep.sessionCount' }}</strong>
                        }
                        @if (day.dayOffNameAr) {
                          <bdi>{{ day | localPair: 'dayOff' }}</bdi>
                        } @else if (!day.sessions && day.isSchoolDay) {
                          <span>—</span>
                        }
                      </a>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: [
    SCHEDULE_TABLE_STYLES,
    `
      app-schedule-state,
      .note {
        display: block;
        margin-block-start: 4px;
      }
      .note {
        font-size: 12px;
        line-height: 18px;
        font-weight: 400;
        color: var(--color-text-muted);
      }
      .day {
        display: grid;
        align-content: start;
        min-block-size: 64px;
        padding: 8px;
        border: 1px solid transparent;
        border-radius: var(--radius-sm);
        font-size: 13px;
        line-height: 20px;
        color: var(--color-text);
        text-decoration: none;
        overflow-wrap: anywhere;
      }
      .day:hover {
        background: var(--color-primary-soft);
      }
      .day[aria-current] {
        border-color: var(--color-primary);
      }
      .date {
        font-size: 12px;
        color: var(--color-text-secondary);
      }
    `,
  ],
})
export class ScheduleMonthView {
  private readonly api = inject(ClassScheduleApi);

  readonly branchId = input.required<string>();
  /** Like `2030-01`. */
  readonly month = input.required<string>();

  protected readonly shown = Loaded.following(() => this.api.month(this.branchId(), this.month()));
  protected readonly rows = computed(() => {
    const month = this.shown.value();
    return month && rowsOf(month);
  });
  protected readonly today = computed(() => this.shown.value()?.today ?? '');
  /** The days of the week of today. Without it any week does: they all have the same days of the week. */
  protected readonly columns = computed(() => {
    const weeks = (this.rows() ?? []).map(({ days }) => days);
    return weeks.find((days) => days.some(({ date }) => date === this.today())) ?? weeks[0] ?? [];
  });
}
