import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LocalNamePipe, TextLangDirective, Sentence, WaitsDirective } from '@shared';
import { PRIORITIES, ScheduleItem } from '../data-access/class-schedule-models';
import { groupedWith, movedBy } from '../data-access/class-schedule-view';
import { ClassScheduleStore } from '../data-access/class-schedule.store';
import { IepDayPipe } from '../ui/day-text';
import { groupMark, sentenceNames } from '../ui/group-text';
import { IepPersonPipe, IepStudentNamePipe, studentName } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { SessionStatusTag } from '../ui/session-text';
import { TeacherDay } from './teacher-week';

type Step = 1 | -1;
const moveId = (item: ScheduleItem, step: Step): string =>
  `${step < 0 ? 'up' : 'down'}-${item.sessionId}`;

/**
 * The numbered list of a teacher's day, by priority. Each tap moves a session by one and is saved at once. The order is a suggestion
 * only.
 */
@Component({
  selector: 'app-teacher-day-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepDayPipe,
    IepMinutesPipe,
    IepPersonPipe,
    IepStudentNamePipe,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatIcon,
    SessionStatusTag,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      <bdi>{{ teacher() | iepPerson }}</bdi>
    </h2>
    <mat-dialog-content>
      @if (store.notice(); as notice) {
        <div class="alert alert-warning" role="alert">{{ notice | transloco }}</div>
      }
      <p>
        {{ data.day | iepDay: 'dayAndMonth' }} ·
        @if (length(); as whole) {
          {{ 'iep.classSchedule.day.minutesOf' | transloco: { minutes: minutes(), length: whole } }}
        } @else {
          {{ minutes() | iepMinutes }}
        }
      </p>
      @for (group of groups(); track group.priority) {
        <h3>{{ 'iep.classSchedule.priorities.' + group.priority | transloco }}</h3>
        <ol>
          @for (i of group.items; track i.sessionId) {
            @let student = studentOf(i);
            <li [attr.data-session]="i.sessionId">
              <strong class="number">{{ i.position }}</strong>
              <span class="what">
                <bdi class="name">{{ student && (student | iepStudentName) }}</bdi>
                <span
                  ><bdi>{{ i.service | localName }}</bdi></span
                >
                <bdi class="muted">{{
                  i.room?.name ?? ('iep.classSchedule.noRoom' | transloco)
                }}</bdi>
                @if (i.groupId) {
                  <span class="muted"><app-sentence [text]="groupOf(i)" /></span>
                }
              </span>
              @if (i.status !== 'Planned') {
                <app-session-status [status]="i.status" />
              } @else if (canOrder()) {
                <!-- One at the end of its group stays in reach: a button that goes off would lose the focus. -->
                @for (step of steps; track step) {
                  <button
                    type="button"
                    class="move"
                    [id]="moveIdOf(i, step)"
                    [appWaits]="false"
                    [notNow]="
                      !canMove(i, step) &&
                      (step < 0 ? 'definitions.order.isFirst' : 'definitions.order.isLast')
                    "
                    [attr.aria-label]="
                      (step < 0 ? 'iep.classSchedule.day.up' : 'iep.classSchedule.day.down')
                        | transloco
                          : {
                              student: student ? (student | iepStudentName) : '',
                              service: (i.service | localName),
                            }
                    "
                    (click)="move(i, step)"
                  >
                    <mat-icon
                      [svgIcon]="step < 0 ? 'arrow_upward' : 'arrow_downward'"
                      aria-hidden="true"
                    />
                  </button>
                }
              }
            </li>
          }
        </ol>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.close' | transloco }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    h3 {
      margin: 16px 0 0;
      font-size: 14px;
      font-weight: 700;
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-block: 8px;
      border-block-end: 1px solid var(--color-border);
    }
    .number {
      flex: none;
      min-inline-size: 1.5rem;
      font-variant-numeric: tabular-nums;
    }
    .what {
      display: grid;
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .name {
      font-weight: 500;
    }
    .move {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: 44px;
      block-size: 44px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-primary);
      cursor: pointer;
    }
    .move[aria-disabled='true'] {
      border-color: transparent;
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
      cursor: default;
    }
  `,
})
export class TeacherDayDialog {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly mark = groupMark(sentenceNames);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  protected readonly data = inject<TeacherDay>(MAT_DIALOG_DATA);
  protected readonly store = inject(ClassScheduleStore);

  protected readonly steps: readonly Step[] = [-1, 1];
  protected readonly moveIdOf = moveId;
  protected readonly teacher = computed(() =>
    this.store.week()?.teachers.find((t) => t.id === this.data.teacherId),
  );
  protected readonly minutes = computed(
    () => this.teacher()?.days.find((d) => d.date === this.data.day)?.minutes ?? 0,
  );
  protected readonly length = computed(() => this.store.week()?.schedule.schoolDayMinutes ?? null);
  /** The order of a day that has passed stays as it was. */
  protected readonly canOrder = computed(
    () => this.store.canPlan() && this.data.day >= (this.store.week()?.schedule.today ?? ''),
  );
  private readonly list = computed(() => this.store.dayList(this.data.teacherId, this.data.day));
  protected readonly groups = computed(() =>
    PRIORITIES.map((priority) => ({
      priority,
      items: this.list().filter((i) => i.priority === priority),
    })).filter((group) => group.items.length),
  );

  protected studentOf(item: ScheduleItem) {
    return this.store.week()?.students.find((s) => s.id === item.studentId);
  }

  /** With whom it is in a group. */
  protected groupOf(item: ScheduleItem): string {
    return this.mark(groupedWith(item, this.store.week()!));
  }

  protected canMove(item: ScheduleItem, step: Step): boolean {
    return !!movedBy(this.list(), item.sessionId, step);
  }

  protected move(item: ScheduleItem, step: Step): void {
    const ids = movedBy(this.list(), item.sessionId, step);
    if (!ids) return;
    this.store.setOrder(this.data.teacherId, this.data.day, ids);
    const student = this.studentOf(item);
    const text = this.transloco.translate('iep.classSchedule.day.moved', {
      student: student ? studentName(student, this.language.code()) : '',
      n: ids.indexOf(item.sessionId) + 1,
    });
    void this.announcer.announce(text, 'assertive');
    // A line that moves on the page loses the focus.
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>(`[id="${moveId(item, step)}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}
