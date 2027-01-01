import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { Sentence } from '../sentence/sentence';

export interface ConfirmDialogData {
  /** Already translated texts, with their names marked by `markNames`. */
  title: string;
  message: string;
  accept: string;
  cancel: string;
  danger: boolean;
}

/** The dialog opened by `ConfirmService.ask`. Closes with `true` on accept, otherwise `undefined`. */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    Sentence,
  ],
  template: `
    <h2 mat-dialog-title><app-sentence [text]="data.title" /></h2>
    <mat-dialog-content><app-sentence [text]="data.message" /></mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" [mat-dialog-close]="false">
        <app-sentence [text]="data.cancel" />
      </button>
      <button
        matButton="filled"
        type="button"
        [class.danger]="data.danger"
        [mat-dialog-close]="true"
      >
        <app-sentence [text]="data.accept" />
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
