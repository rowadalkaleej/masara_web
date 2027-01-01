import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError, BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  LoadFailed,
  Loaded,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
  Sentence,
} from '@shared';
import { ScheduleService } from '../data-access/class-schedule-models';
import { coloursOf } from '../data-access/class-schedule-view';
import { ClassScheduleApi } from '../data-access/class-schedule.api';
import {
  CHANGED_MEANWHILE,
  ClassScheduleStore,
  scheduleErrorKey,
} from '../data-access/class-schedule.store';
import { IepDayPipe } from '../ui/day-text';
import { IepPersonPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { IepRefusalParamsPipe } from '../ui/session-text';
import { SERVICE_COLOURS, whyKey } from './schedule-ui';
import { FreeCell } from './week-register';

/**
 * What can be placed on a free day of a student: each service with something left, and on a second press those with nothing left for
 * this week. One tap places the next session. It closes with the id of the session.
 */
@Component({
  selector: 'app-place-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepDayPipe,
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
    NgTemplateOutlet,
    TranslocoPipe,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      @if (student(); as s) {
        <bdi>{{ s | iepStudentName }}</bdi>
      }
    </h2>
    <mat-dialog-content>
      <p>{{ data.day | iepDay: 'dayAndMonth' }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">
          <app-sentence [key]="e.key" [params]="e | iepRefusalParams" />
        </div>
      }
      @if (choices.failed()) {
        <app-load-failed (retry)="choices.reload()" />
      } @else if (!choices.value()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      } @else {
        @if (due().length) {
          <ng-container [ngTemplateOutlet]="list" [ngTemplateOutletContext]="{ services: due() }" />
        } @else {
          <p>
            {{
              (extra().length
                ? 'iep.classSchedule.place.nothingLeft'
                : 'iep.classSchedule.place.noneWithoutDay'
              ) | transloco
            }}
          </p>
        }
        @if (extra().length) {
          <button
            matButton
            type="button"
            [attr.aria-expanded]="showsExtra()"
            (click)="showsExtra.set(!showsExtra())"
          >
            {{ 'iep.classSchedule.place.extra' | transloco }}
          </button>
          @if (showsExtra()) {
            <ng-container
              [ngTemplateOutlet]="list"
              [ngTemplateOutletContext]="{ services: extra() }"
            />
          }
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="saving()">
        {{ 'common.close' | transloco }}
      </button>
    </mat-dialog-actions>
    <ng-template #list let-services="services">
      <ul>
        @for (o of $any(services); track o.service.id) {
          <li>
            <button
              type="button"
              [class]="'service ' + o.colour"
              [disabled]="!!o.why"
              [appWaits]="saving()"
              (click)="place(o.service)"
            >
              <strong
                ><bdi>{{ o.service.service | localName }}</bdi></strong
              >
              <span
                ><bdi>{{ o.service.substitute ?? o.service.teacher | iepPerson }}</bdi></span
              >
              @if (o.why) {
                <span>{{ o.why | transloco }}</span>
              }
            </button>
          </li>
        }
      </ul>
    </ng-template>
  `,
  styles: [
    SERVICE_COLOURS,
    `
      p {
        margin: 0 0 12px;
      }
      ul {
        display: grid;
        gap: 8px;
        margin: 0 0 12px;
        padding: 0;
        list-style: none;
      }
      .service {
        display: grid;
        inline-size: 100%;
        min-block-size: 56px;
        padding: 8px 12px;
        border: 0;
        border-radius: var(--radius-sm);
        font: inherit;
        text-align: start;
        overflow-wrap: anywhere;
        cursor: pointer;
      }
      .service:hover:not(:disabled, [aria-disabled='true']) {
        text-decoration: underline;
      }
      .service:disabled,
      .service[aria-disabled='true'] {
        background: var(--color-neutral-soft);
        color: var(--color-neutral);
        cursor: default;
      }
    `,
  ],
})
export class PlaceDialog {
  private readonly api = inject(ClassScheduleApi);
  private readonly ref = inject<MatDialogRef<PlaceDialog, string>>(MatDialogRef);
  private readonly store = inject(ClassScheduleStore);
  private readonly branchId = inject(BranchContextService).activeBranchId()!;
  protected readonly data = inject<FreeCell>(MAT_DIALOG_DATA);

  protected readonly choices = Loaded.now(() =>
    this.api.days(this.branchId, this.data.day, { studentId: this.data.studentId }),
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<{ key: string; args?: Record<string, unknown> } | null>(null);
  protected readonly showsExtra = signal(false);

  protected readonly student = computed(() =>
    this.store.week()?.students.find((s) => s.id === this.data.studentId),
  );
  /** Those that have a session to place, each with why it cannot stand on this day. */
  private readonly offered = computed(() => {
    const week = this.store.week();
    const colours = week && coloursOf(week);
    return (this.student()?.services ?? [])
      .filter((service) => service.hasNext)
      .map((service) => {
        const refusal = this.choices
          .value()
          ?.find((c) => c.sessionServiceId === service.id)
          ?.days.find((d) => d.date === this.data.day)?.refusal;
        return {
          service,
          colour: colours?.get(service.service.id) ?? '',
          why: refusal ? whyKey(refusal.code) : null,
        };
      });
  });
  protected readonly due = computed(() => this.offered().filter((o) => o.service.left > 0));
  protected readonly extra = computed(() => this.offered().filter((o) => o.service.left === 0));

  constructor() {
    staysOpenWhile(() => this.saving());
  }

  protected place(service: ScheduleService): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.store.place(service.id, this.data.day).subscribe({
      next: (edit) => this.ref.close(edit.item?.sessionId),
      error: (e: ApiError) => {
        this.saving.set(false);
        const key = scheduleErrorKey(e);
        this.error.set({ key, args: e.args });
        // What was offered is out of date.
        this.choices.reload();
        this.store.refresh(key === CHANGED_MEANWHILE ? key : null);
      },
    });
  }
}
