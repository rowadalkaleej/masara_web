import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';
import { ScheduleDay, ScheduleItem, ScheduleTeacher } from '../data-access/class-schedule-models';
import { IepCountPipe } from '../ui/count-text';
import { IepDayPipe } from '../ui/day-text';
import { IepPersonPipe } from '../ui/iep-ui';
import { OpensOnToday, SCHEDULE_TABLE_STYLES, ScheduleDayHead, isOpenDay } from './schedule-ui';

/** One day of one teacher. */
export interface TeacherDay {
  teacherId: string;
  day: string;
}

/** The id of the button that opens it. */
export const teacherDayId = ({ teacherId, day }: TeacherDay): string => `day-${teacherId}-${day}`;

/** The same week by teacher: how many sessions each day has, whether it is full, and who is absent. A tap opens the list of the day. */
@Component({
  selector: 'app-teacher-week',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepCountPipe,
    IepDayPipe,
    IepPersonPipe,
    OpensOnToday,
    ScheduleDayHead,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    <div class="scroll" [appOpensOnToday]="today()" [days]="days()">
      <table>
        <caption class="cdk-visually-hidden">
          {{
            'iep.classSchedule.title' | transloco
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ 'iep.classSchedule.teacher' | transloco }}</th>
            @for (day of days(); track day.date) {
              <th scope="col"><app-schedule-day-head [day]="day" /></th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.teacher.id) {
            <tr>
              <th scope="row">
                <bdi>{{ row.teacher | iepPerson }}</bdi>
              </th>
              @for (cell of row.cells; track cell.day) {
                <td [class.closed]="!cell.isOpen">
                  @if (cell.hasList) {
                    @let list =
                      'iep.classSchedule.day.open'
                        | transloco
                          : {
                              teacher: (row.teacher | iepPerson),
                              day: (cell.day | iepDay: 'dayAndMonth'),
                              sessions: (cell.sessions | iepCount: 'iep.sessionCount'),
                            };
                    @let fullToo =
                      cell.isFull
                        ? ('iep.classSchedule.cell.also'
                          | transloco
                            : { label: list, more: ('iep.classSchedule.day.full' | transloco) })
                        : list;
                    @let label =
                      cell.isAbsent
                        ? ('iep.classSchedule.cell.also'
                          | transloco
                            : {
                                label: fullToo,
                                more: ('iep.classSchedule.day.absent' | transloco),
                              })
                        : fullToo;
                    <button
                      type="button"
                      class="day"
                      [id]="idOf(cell)"
                      [attr.aria-label]="label"
                      (click)="opened.emit(cell)"
                    >
                      <span>{{ cell.sessions | iepCount: 'iep.sessionCount' }}</span>
                      @if (cell.isFull) {
                        <strong>{{ 'iep.classSchedule.day.full' | transloco }}</strong>
                      }
                      @if (cell.isAbsent) {
                        <strong>{{ 'iep.classSchedule.day.absent' | transloco }}</strong>
                      }
                    </button>
                  } @else {
                    <span class="none">{{
                      cell.isAbsent ? ('iep.classSchedule.day.absent' | transloco) : '—'
                    }}</span>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [
    SCHEDULE_TABLE_STYLES,
    `
      .day {
        display: grid;
        align-content: center;
        inline-size: 100%;
        min-block-size: 44px;
        padding: 4px 8px;
        border: 0;
        border-radius: var(--radius-sm);
        background: var(--color-primary-soft);
        color: var(--color-primary-ink);
        font-size: 13px;
        line-height: 20px;
        text-align: start;
      }
      .day:hover {
        text-decoration: underline;
      }
      .none {
        display: block;
        padding: 12px 8px;
        font-size: 13px;
        line-height: 20px;
        color: var(--color-text-muted);
      }
    `,
  ],
})
export class TeacherWeek {
  readonly days = input.required<readonly ScheduleDay[]>();
  /** In the branch. */
  readonly today = input.required<string>();
  readonly teachers = input.required<readonly ScheduleTeacher[]>();
  readonly items = input.required<readonly ScheduleItem[]>();
  /** Null while the branch has not set it: then no day is full. */
  readonly schoolDayMinutes = input.required<number | null>();
  readonly opened = output<TeacherDay>();

  protected readonly idOf = teacherDayId;
  protected readonly rows = computed(() => {
    // Also those that were not held, which the numbers leave out.
    const withList = new Set(this.items().map((i) => `${i.teacherId}|${i.day}`));
    const length = this.schoolDayMinutes();
    return this.teachers().map((teacher) => ({
      teacher,
      cells: this.days().map((day) => {
        const found = teacher.days.find((d) => d.date === day.date);
        return {
          teacherId: teacher.id,
          day: day.date,
          isOpen: isOpenDay(day),
          hasList: withList.has(`${teacher.id}|${day.date}`),
          sessions: found?.sessions ?? 0,
          isFull: length !== null && (found?.minutes ?? 0) >= length,
          isAbsent: !!found?.isAbsent,
        };
      }),
    }));
  });
}
