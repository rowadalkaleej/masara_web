import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';

export interface ImageDialogData {
  /** The object URL of the loaded image; whoever opens the dialog releases it. */
  url: string;
  name: string;
}

/** An image of a message in full. */
@Component({
  selector: 'app-image-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      <bdi>{{ data.name }}</bdi>
    </h2>
    <mat-dialog-content><img [src]="data.url" [alt]="data.name" /></mat-dialog-content>
    <mat-dialog-actions align="end">
      <a matButton="outlined" [href]="data.url" [download]="data.name">{{
        'conversations.files.download' | transloco
      }}</a>
      <button matButton="filled" type="button" mat-dialog-close>
        {{ 'common.close' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    h2 {
      overflow-wrap: anywhere;
    }
    img {
      display: block;
      max-inline-size: 100%;
    }
  `,
})
export class ImageDialog {
  protected readonly data = inject<ImageDialogData>(MAT_DIALOG_DATA);
}
