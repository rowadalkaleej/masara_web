import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { ReportStore } from '../data-access/report.store';
import { ReportsApi } from '../data-access/reports.api';
import { textControl } from '../feature-iep/controls';
import { closesByButtonOnly } from '../feature-iep/iep-dialog';
import { WrittenField } from '../feature-iep/section-form';

/** Decides, with a reason, that a Draft of a report does not go out. It stays to be read. */
@Component({
  selector: 'app-discard-report-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    TranslocoPipe,
    WrittenField,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ 'iep.report.discard.title' | transloco }}
    </h2>
    <form (submit)="$event.preventDefault(); discard()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p>{{ 'iep.report.discard.whatItDoes' | transloco }}</p>
        <app-written-field
          [label]="'iep.actions.reason' | transloco"
          inputId="discard-reason"
          [control]="reason"
          [max]="max"
          [required]="true"
          [rows]="3"
        />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="store.busy()">
          {{ 'iep.report.discard.keep' | transloco }}
        </button>
        <button matButton="filled" type="submit" class="danger" [disabled]="store.busy()">
          {{ 'iep.report.discard.send' | transloco }}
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
export class DiscardReportDialog implements HasUnsavedChanges {
  private readonly api = inject(ReportsApi);
  private readonly ref = inject<MatDialogRef<DiscardReportDialog>>(MatDialogRef);
  protected readonly store = inject(ReportStore);

  protected readonly max = NOTE_MAX;
  protected readonly error = signal<string | null>(null);
  protected readonly reason = textControl(NOTE_MAX);

  constructor() {
    closesByButtonOnly(this.ref, this.reason);
  }

  hasUnsavedChanges(): boolean {
    return this.reason.dirty;
  }

  protected discard(): void {
    this.reason.markAsTouched();
    if (this.reason.invalid) return;
    this.error.set(null);
    this.store.save((report) => this.api.discard(report, this.reason.value.trim()), {
      done: () => this.ref.close(),
      refused: (key) => this.error.set(key),
      stillShown: (report) => {
        if (report.canEdit) return true;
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
      saidKey: 'iep.report.discard.done',
    });
  }
}
