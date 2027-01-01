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
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective, staysOpenWhile, closesByButtonOnly } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { ProgressReport } from '../data-access/report-models';
import { ReportStore } from '../data-access/report.store';
import { ReportsApi } from '../data-access/reports.api';
import { textControl } from '../feature-iep/controls';
import { WrittenField } from '../feature-iep/section-form';

/** Both take a report out of the way of the guardians, and keep it for the staff. */
export type ReasonedAct = 'discard' | 'withdraw';

const MAY: Record<ReasonedAct, (report: ProgressReport) => boolean> = {
  discard: (report) => report.canEdit,
  withdraw: (report) => report.canWithdraw,
};

/** Decides, with a reason, that a Draft of a report does not go out, or that a published one is withdrawn. It stays to be read. */
@Component({
  selector: 'app-report-reason-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    TranslocoPipe,
    WrittenField,
    WaitsDirective,
  ],
  template: `
    @let texts = 'iep.report.' + act + '.';
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ texts + 'title' | transloco }}
    </h2>
    <form (submit)="$event.preventDefault(); send()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p>{{ texts + 'whatItDoes' | transloco }}</p>
        @if (takesDraftAlong()) {
          <p>{{ 'iep.report.withdraw.draftGoes' | transloco }}</p>
        }
        <app-written-field
          [label]="'iep.actions.reason' | transloco"
          [inputId]="act + '-reason'"
          [control]="reason"
          [max]="max"
          [required]="true"
          [rows]="3"
        />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="store.busy()">
          {{ texts + 'keep' | transloco }}
        </button>
        <button matButton="filled" type="submit" class="danger" [appWaits]="store.busy()">
          {{ texts + 'send' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 16px;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ReportReasonDialog implements HasUnsavedChanges {
  private readonly api = inject(ReportsApi);
  private readonly ref = inject<MatDialogRef<ReportReasonDialog>>(MatDialogRef);
  protected readonly act = inject<ReasonedAct>(MAT_DIALOG_DATA);
  protected readonly store = inject(ReportStore);

  protected readonly max = NOTE_MAX;
  protected readonly error = signal<string | null>(null);
  protected readonly reason = textControl(NOTE_MAX);
  /** An updated version is being prepared. */
  protected readonly takesDraftAlong = computed(
    () =>
      this.act === 'withdraw' &&
      !!this.store.report()?.versions.some(({ status }) => status === 'Draft'),
  );

  constructor() {
    staysOpenWhile(() => this.store.busy());
    closesByButtonOnly(this.reason);
  }

  hasUnsavedChanges(): boolean {
    return this.reason.dirty;
  }

  protected send(): void {
    this.reason.markAsTouched();
    if (this.reason.invalid) return;
    this.error.set(null);
    this.store.save((report) => this.api[this.act](report, this.reason.value.trim()), {
      done: () => this.ref.close(),
      refused: (key) => this.error.set(key),
      stillShown: (report) => {
        if (MAY[this.act](report)) return true;
        // The page behind says why, and has the reason to copy.
        this.store.keep([
          {
            titleKey: 'iep.actions.reason',
            about: '',
            text: this.reason.value.trim(),
            stillShown: () => false,
          },
        ]);
        this.ref.close();
        return false;
      },
      saidKey: `iep.report.${this.act}.done`,
    });
  }
}
