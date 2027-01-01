import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { FILE_OPENINGS_DIALOG, FileOpening, FileOpeningsDialog } from './file-openings-dialog';
import { saveAs } from './scan-file';
import { WaitsDirective } from '../../directives/waits.directive';
import { TextLangDirective } from '../../directives/text-lang.directive';

/** How a stored file is reached. */
export interface FileAccess {
  /** Of the file, so that another one starts without the error of the one before it. */
  id: string;
  fileName: string;
  /** The API logs each opening, so it is asked only when the user does. */
  read: () => Observable<Blob>;
  /** Who opened it. Null for who may not see that. */
  openings: (() => Observable<FileOpening[]>) | null;
  /** The message key of an error, or null when the user has been told. */
  errorKey: (error: ApiError) => string | null;
}

/** The name of a stored file, which downloads it, and for a Supervisor who opened it. */
@Component({
  selector: 'app-stored-file',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, WaitsDirective, TextLangDirective],
  template: `
    @let f = file();
    <button type="button" class="link-button" [appWaits]="downloading()" (click)="download()">
      <span class="cdk-visually-hidden">{{ 'common.files.download' | transloco }}</span>
      <bdi>{{ f.fileName }}</bdi>
    </button>
    @if (f.openings) {
      <button matButton type="button" (click)="showOpenings()">
        {{ 'common.files.openings.show' | transloco }}
        <span class="cdk-visually-hidden">{{ f.fileName }}</span>
      </button>
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .link-button {
      text-align: start;
    }
  `,
})
export class StoredFile {
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);

  readonly file = input.required<FileAccess>();

  protected readonly downloading = signal(false);
  protected readonly error = linkedSignal<string, string | null>({
    source: () => this.file().id,
    computation: () => null,
  });

  protected showOpenings(): void {
    const { fileName, openings, errorKey } = this.file();
    this.dialog.open(FileOpeningsDialog, {
      ...FILE_OPENINGS_DIALOG,
      data: { fileName, load: openings!, errorKey },
    });
  }

  protected download(): void {
    const { fileName, read, errorKey } = this.file();
    this.downloading.set(true);
    this.error.set(null);
    read().subscribe({
      next: (blob) => {
        this.downloading.set(false);
        saveAs(this.document, blob, fileName);
      },
      error: (e: ApiError) => {
        this.downloading.set(false);
        this.error.set(errorKey(e));
      },
    });
  }
}
