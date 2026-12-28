import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ErrorKey, FormField, ListSelect, Loaded, appDateText, localText } from '@shared';
import { map } from 'rxjs';
import { PublishedReport, ReportRequestsApi } from '../data-access/report-requests.api';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover, returnTo } from '../ui/focus';
import { isolated } from '../ui/isolated';

export interface LinkReportData {
  conversationId: string;
  studentId: string;
  /** The reports that are in the request, which are not offered. */
  linkedIds: readonly string[];
}

/** Closes with `outdated` when the conversation can no longer be found. */
export type LinkReportResult = 'linked' | 'outdated';

const REPORT_NOT_FOUND = 'conversations.report_requests.report_not_found';

/** A Supervisor answers a report request with a published report of the student. */
@Component({
  selector: 'app-link-report-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    ListSelect,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  template: `
    @let texts = 'conversations.reportRequest.answer.dialog.';
    <h2 mat-dialog-title>{{ texts + 'title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="send()" novalidate>
      <mat-dialog-content>
        <p class="intro">{{ texts + 'intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
        }
        <app-form-field
          [label]="texts + 'report' | transloco"
          for="link-report"
          [required]="true"
          [control]="form.controls.reportId"
        >
          <app-list-select
            inputId="link-report"
            formControlName="reportId"
            [list]="reports"
            [textOf]="titleOf"
            emptyKey="conversations.reportRequest.answer.dialog.none"
          />
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton="outlined" type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" class="send" type="submit" [disabled]="busy()">
          {{ texts + 'submit' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .intro {
      margin: 0 0 16px;
    }
  `,
})
export class LinkReportDialog {
  private readonly api = inject(ReportRequestsApi);
  private readonly data = inject<LinkReportData>(MAT_DIALOG_DATA);
  private readonly dateText = appDateText();
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<LinkReportDialog, LinkReportResult>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly moveFocus = focusMover();

  protected readonly reports = Loaded.now(() =>
    this.api
      .publishedReports(this.data.studentId)
      .pipe(map((reports) => reports.filter(({ id }) => !this.data.linkedIds.includes(id)))),
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({
    reportId: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  protected readonly titleOf = ({ kind, term, firstDay, lastDay }: PublishedReport) =>
    this.transloco.translate(`conversations.reportRequest.reports.${kind}`, {
      term: isolated(localText(this.language.code(), term?.name)),
      from: isolated(this.dateText(firstDay)),
      to: isolated(this.dateText(lastDay)),
    });

  protected send(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.setBusy(true);
    this.error.set(null);
    this.api.link(this.data.conversationId, this.form.controls.reportId.value).subscribe({
      next: () => this.ref.close('linked'),
      error: (e: ApiError) => {
        this.setBusy(false);
        if (e.status === 404 && e.code !== REPORT_NOT_FOUND) {
          this.ref.close('outdated');
          return;
        }
        this.error.set(applyFormErrors(this.form, e, silentErrorKey));
        if (e.status === 404 || e.status === 409) {
          // Withdrawn or linked by somebody else meanwhile: the choice is out of date.
          this.form.controls.reportId.reset();
          this.reports.reload();
        }
        // It lost the focus while it was disabled.
        this.moveFocus(returnTo('.send'));
      },
    });
  }

  /** Stays open while it is being sent, so that the page behind it learns of it. */
  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.ref.disableClose = busy;
  }
}
