import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LocalNamePipe, localName, TextLangDirective } from '@shared';
import { ScheduleDay, ScheduleItem, ScheduleStudent } from '../data-access/class-schedule-models';
import { cellKey, cellsOf, groupedWith, leftOf } from '../data-access/class-schedule-view';
import { IepCountPipe } from '../ui/count-text';
import { dayInWords } from '../ui/day-text';
import { groupMark } from '../ui/group-text';
import { IepStudentNamePipe, studentName } from '../ui/iep-ui';
import {
  OpensOnToday,
  SCHEDULE_TABLE_STYLES,
  SERVICE_COLOURS,
  ScheduleDayHead,
  cellId,
  isOpenDay,
  sessionId,
} from './schedule-ui';

/** A free place in the register. */
export interface FreeCell {
  studentId: string;
  day: string;
}

/**
 * The week of some students. A cell has the name of each service and no more: whatever else there is to know of a session comes on a
 * tap.
 */
@Component({
  selector: 'app-week-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepCountPipe,
    IepStudentNamePipe,
    LocalNamePipe,
    MatIcon,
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
            <th scope="col">{{ 'iep.classSchedule.student' | transloco }}</th>
            @for (day of days(); track day.date) {
              <th scope="col"><app-schedule-day-head [day]="day" /></th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.student.id) {
            <tr>
              <th scope="row">
                <bdi>{{ row.student | iepStudentName }}</bdi>
                @if (row.student.services.length) {
                  <span class="left" [class.some]="row.left">{{
                    row.left
                      ? (row.left | iepCount: 'iep.classSchedule.left')
                      : ('iep.classSchedule.complete' | transloco)
                  }}</span>
                }
              </th>
              @for (cell of row.cells; track cell.day.date) {
                <td [class.closed]="!cell.isOpen">
                  @for (item of cell.items; track item.sessionId) {
                    <button
                      type="button"
                      [class]="'session ' + colours().get(item.service.id)"
                      [class.draft]="item.isDraft"
                      [id]="sessionIdOf(item.sessionId)"
                      [attr.aria-label]="labelOf(item, row.student)"
                      (click)="opened.emit(item.sessionId)"
                    >
                      <span
                        ><bdi>{{ item.service | localName }}</bdi></span
                      >
                      @if (item.groupId) {
                        <mat-icon class="masara-icon-sm" svgIcon="group" aria-hidden="true" />
                      }
                      @if (item.problem) {
                        <mat-icon class="masara-icon-sm" svgIcon="warning" aria-hidden="true" />
                      } @else if (item.status !== 'Planned') {
                        <mat-icon class="masara-icon-sm" svgIcon="lock" aria-hidden="true" />
                      }
                    </button>
                  }
                  @if (cell.isOpen && canPlan() && row.student.services.length) {
                    <button
                      type="button"
                      class="add"
                      [class.beside]="cell.items.length"
                      [id]="cellIdOf(row.student.id, cell.day.date)"
                      [attr.aria-label]="placeLabelOf(row.student, cell.day.date)"
                      (click)="placed.emit({ studentId: row.student.id, day: cell.day.date })"
                    >
                      <mat-icon class="masara-icon-sm" svgIcon="add" aria-hidden="true" />
                    </button>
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
    SERVICE_COLOURS,
    `
      .left {
        display: block;
        font-size: 12px;
        line-height: 18px;
        font-weight: 400;
        color: var(--color-text-muted);
      }
      .left.some {
        font-weight: 700;
        color: var(--color-text);
      }
      .session,
      .add {
        display: flex;
        align-items: center;
        inline-size: 100%;
        min-block-size: 44px;
        padding: 4px 8px;
        border-radius: var(--radius-sm);
      }
      .session {
        gap: 4px;
        border: 2px solid transparent;
        font-size: 13px;
        line-height: 20px;
        font-weight: 500;
        text-align: start;
      }
      .session > span {
        flex: 1;
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
      .session mat-icon {
        flex: none;
      }
      .session + button {
        margin-block-start: 4px;
      }
      .session.draft {
        border: 2px dashed currentcolor;
      }
      .session:hover {
        text-decoration: underline;
      }
      .add {
        justify-content: center;
        border: 1px solid transparent;
        background: none;
        color: var(--color-primary);
        opacity: 0;
      }
      .add.beside {
        min-block-size: 24px;
        padding-block: 0;
      }
      td:hover > .add,
      .add:focus {
        border-color: var(--color-border-strong);
        background: var(--color-surface);
        opacity: 1;
      }
      /* A finger does not hover, so it has to see where it can tap. */
      @media (hover: none) {
        .add {
          opacity: 1;
        }
        .add.beside {
          min-block-size: 44px;
        }
      }
    `,
  ],
})
export class WeekRegister {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly inWords = dayInWords();
  private readonly mark = groupMark();

  readonly days = input.required<readonly ScheduleDay[]>();
  /** In the branch. */
  readonly today = input.required<string>();
  readonly students = input.required<readonly ScheduleStudent[]>();
  readonly items = input.required<ScheduleItem[]>();
  /** Every one of the week: a group can have a student who is not shown. */
  readonly allStudents = input.required<ScheduleStudent[]>();
  /** The class with its colour, by the id of the service in the catalog. */
  readonly colours = input.required<ReadonlyMap<string, string>>();
  readonly canPlan = input.required<boolean>();
  /** The id of a session that was tapped. */
  readonly opened = output<string>();
  readonly placed = output<FreeCell>();

  protected readonly sessionIdOf = sessionId;
  protected readonly cellIdOf = cellId;
  protected readonly rows = computed(() => {
    const cells = cellsOf(this.items());
    const days = this.days().map((day) => ({ day, isOpen: isOpenDay(day) }));
    return this.students().map((student) => ({
      student,
      left: leftOf([student]),
      cells: days.map((d) => ({ ...d, items: cells.get(cellKey(student.id, d.day.date)) ?? [] })),
    }));
  });

  /** All that the cell says by its place in the table, its edge or its icon. */
  protected labelOf(item: ScheduleItem, student: ScheduleStudent): string {
    const t = (key: string, params?: object) => this.transloco.translate(key, params);
    const lang = this.language.code();
    const more = [
      ...(item.isDraft ? [t('iep.classSchedule.cell.draft')] : []),
      ...(item.status === 'Planned' ? [] : [t(`iep.sessions.statuses.${item.status}`)]),
      ...(item.groupId
        ? [this.mark(groupedWith(item, { items: this.items(), students: this.allStudents() }))]
        : []),
      ...(item.problem ? [t('iep.classSchedule.cell.problem')] : []),
    ];
    return more.reduce(
      (label, also) => t('iep.classSchedule.cell.also', { label, more: also }),
      t('iep.classSchedule.cell.session', {
        service: localName(lang, item.service.nameAr, item.service.nameEn),
        student: studentName(student, lang),
        day: this.inWords(item.day, 'dayAndMonth'),
      }),
    );
  }

  protected placeLabelOf(student: ScheduleStudent, day: string): string {
    return this.transloco.translate('iep.classSchedule.cell.place', {
      student: studentName(student, this.language.code()),
      day: this.inWords(day, 'dayAndMonth'),
    });
  }
}
