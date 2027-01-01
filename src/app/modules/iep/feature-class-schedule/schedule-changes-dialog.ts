import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, TextLangDirective, Sentence } from '@shared';
import { LoggedPlan, ScheduleChange } from '../data-access/class-schedule-models';
import { ClassScheduleApi } from '../data-access/class-schedule.api';
import { PagesShown } from '../data-access/pages-shown';
import { dayInWords } from '../ui/day-text';
import {
  IepIsolatedPipe,
  IepPersonPipe,
  IepStudentNamePipe,
  IepTextPipe,
  isolated,
} from '../ui/iep-ui';
import { IepSessionNamePipe } from '../ui/session-text';

/** What changed in an approved week, the newest first and in words: who, when, and from what to what. */
@Component({
  selector: 'app-schedule-changes-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepPersonPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    IepTextPipe,
    LoadFailed,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ 'iep.classSchedule.changes.title' | transloco }}
    </h2>
    <mat-dialog-content>
      @if (changes.items(); as items) {
        <ul>
          @for (c of items; track c.id) {
            <li>
              @if (c.orderedDay) {
                <p>
                  <app-sentence
                    key="iep.classSchedule.changes.order"
                    [params]="{
                      teacher: (c.teacher | iepPerson | iepIsolated),
                      day: dayOf(c.orderedDay),
                    }"
                  />
                </p>
              } @else {
                <p>
                  @if (c.student) {
                    <strong
                      ><bdi>{{ c.student | iepStudentName }}</bdi></strong
                    >
                    ·
                  }
                  <bdi>{{ c.service | iepText }}</bdi>
                  @if (c.number) {
                    · {{ { number: c.number, total: null } | iepSessionName }}
                  }
                </p>
                @for (line of linesOf(c); track line) {
                  <p><app-sentence [text]="line" /></p>
                }
                @if (c.teacherBefore; as before) {
                  <p>
                    <app-sentence
                      key="iep.classSchedule.changes.teacherChanged"
                      [params]="{
                        from: (before | iepPerson | iepIsolated),
                        to: (c.teacher | iepPerson | iepIsolated),
                      }"
                    />
                  </p>
                }
                <p class="muted">
                  <app-sentence
                    key="iep.classSchedule.changes.teacher"
                    [params]="{ name: (c.teacher | iepPerson | iepIsolated) }"
                  />
                </p>
              }
              <p class="muted">
                <app-sentence
                  key="iep.classSchedule.changes.byAt"
                  [params]="{
                    name: (c.by | iepPerson | iepIsolated),
                    at: (c.at | appDate: 'datetime' | iepIsolated),
                  }"
                />
              </p>
            </li>
          } @empty {
            <li>{{ 'iep.classSchedule.changes.empty' | transloco }}</li>
          }
        </ul>
      } @else if (!changes.failed()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
      @if (changes.failed()) {
        <app-load-failed (retry)="changes.retry()" />
      } @else if (changes.hasMore()) {
        <button matButton="outlined" type="button" (click)="changes.more()">
          {{ 'iep.classSchedule.changes.more' | transloco }}
        </button>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.close' | transloco }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0;
    }
    ul {
      margin: 0 0 12px;
      padding: 0;
      list-style: none;
    }
    li {
      padding-block: 12px;
      border-block-end: 1px solid var(--color-border);
      overflow-wrap: anywhere;
    }
  `,
})
export class ScheduleChangesDialog {
  private readonly api = inject(ClassScheduleApi);
  private readonly branchId = inject(BranchContextService).activeBranchId()!;
  private readonly inWords = dayInWords();
  private readonly transloco = inject(TranslocoService);
  /** The first day of the week. */
  private readonly week = inject<string>(MAT_DIALOG_DATA);

  protected readonly changes = new PagesShown<ScheduleChange>(
    (page, pageSize) => this.api.changes(this.branchId, this.week, page, pageSize),
    (change) => change.id,
  );

  protected dayOf(day: string | null): string {
    return isolated(day ? this.inWords(day, 'dayAndMonth') : '—');
  }

  protected linesOf({ kind, before, after }: ScheduleChange): string[] {
    const t = (key: string, params: object) =>
      this.transloco.translate(`iep.classSchedule.changes.${key}`, params);
    const [from, to] = [this.dayOf(before?.day ?? null), this.dayOf(after?.day ?? null)];
    switch (kind) {
      case 'Placed':
        return [
          before?.day ? t('movedIn', { from, to }) : t('placed', { day: to }),
          ...(after?.room ? [t('inRoom', { to: this.roomOf(after) })] : []),
          ...(after && after.priority !== 'Normal'
            ? [t('withPriority', { to: this.priorityOf(after) })]
            : []),
        ];
      case 'Removed':
        return [after?.day ? t('movedOut', { from, to }) : t('removed', { day: from })];
      case 'Grouped':
      case 'Ungrouped':
        return [
          t(kind === 'Grouped' ? 'grouped' : 'ungrouped', { day: to }),
          ...this.roomLine(before, after),
        ];
      default:
        return before && after
          ? [
              before.day === after.day ? t('on', { day: to }) : t('moved', { from, to }),
              ...this.roomLine(before, after),
              ...(before.priority === after.priority
                ? []
                : [t('priority', { from: this.priorityOf(before), to: this.priorityOf(after) })]),
            ]
          : [];
    }
  }

  /** Only when it is another Room. */
  private roomLine(before: LoggedPlan | null, after: LoggedPlan | null): string[] {
    if (!before || !after || before.room === after.room) return [];
    const params = { from: this.roomOf(before), to: this.roomOf(after) };
    return [this.transloco.translate('iep.classSchedule.changes.room', params)];
  }

  private roomOf({ room }: LoggedPlan): string {
    return isolated(room ?? this.transloco.translate('iep.classSchedule.noRoom'));
  }

  private priorityOf({ priority }: LoggedPlan): string {
    return isolated(this.transloco.translate(`iep.classSchedule.priorities.${priority}`));
  }
}
