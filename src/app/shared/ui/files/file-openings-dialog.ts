import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { AppDatePipe } from '../../pipes/app-date';
import { localName } from '../../pipes/local-name';
import { TextLangDirective } from '../../directives/text-lang.directive';

export interface FileOpening {
  openedBy: { fullName: string; fullNameEn: string | null };
  openedAt: string;
}

export interface FileOpeningsData {
  /** Null when the title says all. */
  fileName: string | null;
  /** The title of a log of something else than a file. */
  titleKey?: string;
  /** What to say when that one is empty. */
  noneKey?: string;
  /** What to know about the list, as a translation key. */
  hintKey?: string;
  load: () => Observable<FileOpening[]>;
  /** The message key of an error, or null when it needs no words of its own. */
  errorKey: (error: ApiError) => string | null;
}

/** The size of the dialog. */
export const FILE_OPENINGS_DIALOG = { width: '32rem', maxWidth: 'calc(100vw - 32px)' } as const;

/** Who opened a file and when, or another log like it, the newest first. For Supervisors. */
@Component({
  selector: 'app-file-openings-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.titleKey ?? 'common.files.openings.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (data.fileName; as name) {
        <p class="name">
          <bdi>{{ name }}</bdi>
        </p>
      }
      @if (data.hintKey; as hint) {
        <p class="muted">{{ hint | transloco }}</p>
      }
      <div aria-live="polite">
        @if (openings(); as list) {
          <ul>
            @for (o of list; track $index) {
              <li>
                <span
                  ><bdi>{{ nameOf(o) }}</bdi></span
                >
                <bdi class="muted">{{ o.openedAt | appDate: 'datetime' }}</bdi>
              </li>
            }
          </ul>
          @if (!list.length) {
            <p class="muted">
              {{ data.noneKey ?? 'common.files.openings.none' | transloco }}
            </p>
          }
        } @else if (failed(); as key) {
          <p>
            {{ key | transloco }}
            <button type="button" class="link-button" (click)="load()">
              {{ 'common.retry' | transloco }}
            </button>
          </p>
        } @else {
          <p class="muted">{{ 'common.loading' | transloco }}</p>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.close' | transloco }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0;
    }
    .name {
      margin-block-end: 8px;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 4px 12px;
      padding-block: 8px;
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class FileOpeningsDialog {
  private readonly language = inject(LanguageService);
  protected readonly data = inject<FileOpeningsData>(MAT_DIALOG_DATA);
  protected readonly openings = signal<FileOpening[] | null>(null);
  /** A translation key. */
  protected readonly failed = signal<string | null>(null);

  constructor() {
    this.load();
  }

  /** The English name in English when there is one. */
  protected nameOf({ openedBy: who }: FileOpening): string {
    return localName(this.language.code(), who.fullName, who.fullNameEn || who.fullName);
  }

  protected load(): void {
    this.failed.set(null);
    this.data.load().subscribe({
      next: (openings) => this.openings.set(openings),
      error: (e: ApiError) => this.failed.set(this.data.errorKey(e) ?? 'common.loadFailed'),
    });
  }
}
