import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, WaitsDirective } from '@shared';
import { PlaceProblem } from '../data-access/class-schedule-models';
import { leftOf } from '../data-access/class-schedule-view';
import {
  CHANGED_MEANWHILE,
  ClassScheduleStore,
  scheduleErrorKey,
} from '../data-access/class-schedule.store';
import { IepCountPipe } from '../ui/count-text';
import { IepDayPipe } from '../ui/day-text';
import { IepIsolatedPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { problemKey } from './schedule-ui';

const HAS_PROBLEMS = 'iep.class_schedule.has_problems';

/** The last look before the week is approved. It closes with the id of a session whose problem somebody wants to settle. */
@Component({
  selector: 'app-approve-schedule-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepCountPipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepStudentNamePipe,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    TranslocoPipe,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ 'iep.classSchedule.approve.title' | transloco }}
    </h2>
    <mat-dialog-content>
      @if (error(); as key) {
        <div class="alert alert-danger" role="alert">{{ key | transloco }}</div>
      }
      @if (problems(); as found) {
        <div role="alert">
          <p>{{ 'iep.classSchedule.approve.problems' | transloco }}</p>
        </div>
        <ul>
          @for (p of found; track p.sessionId) {
            <li>
              @if (p.item && p.student) {
                <button type="button" class="link-button" (click)="ref.close(p.sessionId)">
                  {{
                    'iep.classSchedule.approve.problem'
                      | transloco
                        : {
                            service: (p.item.service | localName | iepIsolated),
                            student: (p.student | iepStudentName | iepIsolated),
                            day: (p.day | iepDay: 'dayAndMonth' | iepIsolated),
                          }
                  }}
                </button>
              } @else {
                {{ p.day | iepDay: 'dayAndMonth' }}
              }
              <div>{{ problemOf(p.code) | transloco }}</div>
            </li>
          }
        </ul>
      } @else {
        @if (sessions(); as n) {
          <p>
            {{
              'iep.classSchedule.approve.message'
                | transloco
                  : {
                      sessions: (n | iepCount: 'iep.sessionCount'),
                      teachers: (teachers() | iepCount: 'iep.classSchedule.teacherCount'),
                    }
            }}
          </p>
        } @else {
          <p>{{ 'iep.classSchedule.approve.nothing' | transloco }}</p>
        }
        <p>
          @if (left(); as n) {
            {{
              'iep.classSchedule.approve.left'
                | transloco: { sessions: (n | iepCount: 'iep.sessionCount') }
            }}
          } @else {
            {{ 'iep.classSchedule.approve.noneLeft' | transloco }}
          }
        </p>
        @if (sessions()) {
          <p>{{ 'iep.classSchedule.approve.told' | transloco }}</p>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="saving()">
        {{ (problems() ? 'common.close' : 'common.cancel') | transloco }}
      </button>
      @if (!problems()) {
        <button matButton="filled" type="button" [appWaits]="saving()" (click)="approve()">
          {{ 'iep.classSchedule.approve.open' | transloco }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding-block: 8px;
      border-block-start: 1px solid var(--color-border);
      overflow-wrap: anywhere;
    }
    .link-button {
      min-block-size: 24px;
      text-align: start;
    }
  `,
})
export class ApproveScheduleDialog {
  private readonly notifications = inject(NotificationService);
  private readonly store = inject(ClassScheduleStore);
  protected readonly ref = inject<MatDialogRef<ApproveScheduleDialog, string>>(MatDialogRef);

  protected readonly problemOf = problemKey;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly refused = signal<PlaceProblem[] | null>(null);

  /** Those of which a teacher is told: whatever was recorded already is no news. */
  private readonly planned = computed(
    () => this.store.week()?.items.filter((i) => i.status === 'Planned') ?? [],
  );
  protected readonly sessions = computed(() => this.planned().length);
  protected readonly teachers = computed(
    () => new Set(this.planned().map((i) => i.teacherId)).size,
  );
  protected readonly left = computed(() => leftOf(this.store.week()?.students ?? []));
  protected readonly problems = computed(() => {
    const week = this.store.week();
    return (
      this.refused()?.map((p) => ({
        ...p,
        item: week?.items.find((i) => i.sessionId === p.sessionId),
        student: week?.students.find((s) => s.id === p.studentId),
      })) ?? null
    );
  });

  protected approve(): void {
    if (this.saving()) return;
    this.busy(true);
    this.error.set(null);
    this.store.approve().subscribe({
      next: () => {
        this.notifications.success('iep.classSchedule.approve.done');
        this.ref.close();
      },
      error: (e: ApiError) => {
        this.busy(false);
        if (e.code === HAS_PROBLEMS) {
          this.refused.set((e.args?.['problems'] as PlaceProblem[] | undefined) ?? []);
          this.store.refresh();
          return;
        }
        const key = scheduleErrorKey(e);
        if (key === CHANGED_MEANWHILE || !e.code.startsWith('iep.')) {
          this.error.set(key);
          this.store.refresh(key === CHANGED_MEANWHILE ? key : null);
        } else {
          // There is nothing left to approve here: the week is approved already, or over.
          this.store.refresh(key);
          this.ref.close();
        }
      },
    });
  }

  private busy(saving: boolean): void {
    this.saving.set(saving);
    this.ref.disableClose = saving;
  }
}
