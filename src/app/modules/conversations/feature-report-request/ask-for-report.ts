import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { AUTH_ERROR, ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ErrorKey, FormField } from '@shared';
import { TEXT_MAX_LENGTH } from '../data-access/models';
import { ReportRequestsApi } from '../data-access/report-requests.api';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover, returnTo } from '../ui/focus';

/** A guardian asks for a progress report about their child, whose id is the dialog's data. Leads to the conversation it opens. */
@Component({
  selector: 'app-ask-for-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'conversations.reportRequest.ask.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="send()" novalidate>
      <mat-dialog-content>
        <p class="intro">{{ 'conversations.reportRequest.ask.intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
        }
        <app-form-field
          [label]="'conversations.reportRequest.ask.note' | transloco"
          for="report-request-note"
          [hint]="'conversations.reportRequest.ask.noteHint' | transloco"
          [control]="form.controls.note"
        >
          <mat-form-field>
            <textarea
              matInput
              id="report-request-note"
              rows="4"
              dir="auto"
              formControlName="note"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton="outlined" type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" class="send" type="submit" [disabled]="busy()">
          {{ 'conversations.reportRequest.ask.send' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .intro {
      margin: 0 0 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class AskForReport {
  private readonly api = inject(ReportRequestsApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);
  private readonly ref = inject<MatDialogRef<AskForReport>>(MatDialogRef);
  private readonly router = inject(Router);
  private readonly studentId = inject<string>(MAT_DIALOG_DATA);
  private readonly moveFocus = focusMover();

  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({
    note: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(TEXT_MAX_LENGTH),
    }),
  });

  protected send(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    // Not cut off when the page is left: that would abort the request.
    this.api.ask(this.studentId, this.form.controls.note.value.trim()).subscribe({
      next: ({ id }) => {
        this.notifications.success('conversations.reportRequest.ask.sent');
        // Back in the browser closes the dialog, and they stay where that led.
        if (this.destroyRef.destroyed) return;
        this.ref.close();
        void this.router.navigate(['/conversations', id]);
      },
      error: (e: ApiError) => {
        if (e.code === AUTH_ERROR.guardianPortalClosed) {
          // A page of its own opens and says so. The dialog would stay on top of it.
          this.ref.close();
          return;
        }
        this.busy.set(false);
        this.error.set(applyFormErrors(this.form, e, silentErrorKey));
        // It lost the focus while it was disabled.
        this.moveFocus(returnTo('.send'));
      },
    });
  }
}
