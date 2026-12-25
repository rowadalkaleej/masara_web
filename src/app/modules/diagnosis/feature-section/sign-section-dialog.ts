import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { diagnosisErrorKey, isOutdated } from '../ui/diagnosis-ui';
import { isAnswered } from './section-form';

/** Closes with the signed section, or with the error when the page behind is out of date. */
export type SignSectionResult = { section: SectionDetails } | { error: ApiError };

/** The signing step of a saved section: how many items have no answer, and that signing ends the editing. */
@Component({
  selector: 'app-sign-section-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.sections.sign.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (unanswered) {
        <p class="alert alert-warning unanswered" [attr.data-count]="unanswered">
          {{
            'diagnosis.sections.sign.unanswered'
              | transloco: { count: unanswered, total: section.items.length }
          }}
        </p>
      } @else {
        <p>{{ 'diagnosis.sections.sign.allAnswered' | transloco }}</p>
      }
      <p>{{ 'diagnosis.sections.sign.final' | transloco }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [disabled]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button matButton="filled" type="button" [disabled]="busy()" (click)="sign()">
        {{ 'diagnosis.sections.sign.action' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
})
export class SignSectionDialog {
  private readonly api = inject(SectionsApi);
  private readonly ref = inject<MatDialogRef<SignSectionDialog, SignSectionResult>>(MatDialogRef);
  protected readonly section = inject<SectionDetails>(MAT_DIALOG_DATA);

  protected readonly unanswered = this.section.items.filter((i) => !isAnswered(i)).length;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected sign(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.sign(this.section).subscribe({
      next: (section) => this.ref.close({ section }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code.startsWith('diagnosis.') || isOutdated(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
