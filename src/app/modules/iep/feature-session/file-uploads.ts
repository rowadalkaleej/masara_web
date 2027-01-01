import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { MB, TextLangDirective, Sentence } from '@shared';
import { SESSION_FILE_KINDS, SessionFileKind } from '../data-access/session-file-models';
import {
  NOT_KNOWN,
  SESSION_FILE_FORMATS,
  SessionFilesStore,
} from '../data-access/session-files.store';
import { IepIsolatedPipe } from '../ui/iep-ui';

/**
 * Adds files to a session: a button for each kind, and below it how far each file is. A phone offers what its own apps recorded, because
 * the buttons ask for a file and not for the camera.
 */
@Component({
  selector: 'app-file-uploads',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepIsolatedPipe,
    MatButton,
    MatIcon,
    MatProgressBar,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let titleId = 'add-file-' + sessionId();
    <h3 [id]="titleId">{{ 'iep.record.files.add' | transloco }}</h3>
    <div class="kinds" role="group" [attr.aria-labelledby]="titleId">
      @for (kind of kinds; track kind) {
        <button matButton="outlined" type="button" (click)="picker.click()">
          <mat-icon svgIcon="upload_file" aria-hidden="true" />
          {{ 'iep.record.files.kinds.' + kind | transloco }}
        </button>
        <input
          #picker
          type="file"
          hidden
          multiple
          [accept]="formats[kind].accept"
          [attr.data-kind]="kind"
          (change)="pick(kind, picker)"
        />
      }
    </div>
    <p class="muted">{{ 'iep.record.files.limits' | transloco: limits }}</p>
    <ul>
      @for (u of store.uploads(); track u.id) {
        <li>
          <bdi class="name">{{ u.file.name }}</bdi>
          @if (u.refusal; as r) {
            <div class="alert alert-danger" role="alert">
              <span>
                @if (r.key !== notKnown) {
                  <app-sentence
                    key="iep.record.files.notAdded"
                    [params]="{ name: (u.file.name | iepIsolated) }"
                  />&ngsp;
                }
                <app-sentence [key]="r.key" [params]="r.params" />
              </span>
            </div>
          } @else if (u.percent === null) {
            <span class="muted">{{ 'iep.record.files.waits' | transloco }}</span>
          } @else {
            <mat-progress-bar
              [value]="u.percent"
              [attr.aria-label]="
                'iep.record.files.sending' | transloco: { name: (u.file.name | iepIsolated) }
              "
            />
            <span>{{ 'iep.record.files.percent' | transloco: { percent: u.percent } }}</span>
          }
          <div class="actions">
            @if (u.canRetry) {
              <button matButton="outlined" type="button" (click)="store.retry(u.id)">
                {{ 'common.retry' | transloco }}
                <span class="cdk-visually-hidden">{{ u.file.name }}</span>
              </button>
            }
            <button matButton type="button" (click)="drop(u.id)">
              {{ (u.refusal ? 'common.close' : 'common.cancel') | transloco }}
              <span class="cdk-visually-hidden">{{ u.file.name }}</span>
            </button>
          </div>
        </li>
      }
    </ul>
    <p class="arrived" role="status">
      @if (store.arrived(); as name) {
        <app-sentence key="iep.record.files.arrived" [params]="{ name: (name | iepIsolated) }" />
      }
    </p>
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
    }
    .kinds,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    p {
      margin: 8px 0 0;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      gap: 4px;
      padding-block: 8px;
    }
    .name,
    .arrived {
      overflow-wrap: anywhere;
    }
    .arrived {
      font-weight: 500;
    }
  `,
})
export class FileUploads {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly store = inject(SessionFilesStore);
  /** The page of a group has this part once for each student. */
  readonly sessionId = input.required<string>();
  protected readonly kinds = SESSION_FILE_KINDS;
  protected readonly notKnown = NOT_KNOWN;
  protected readonly formats = SESSION_FILE_FORMATS;
  protected readonly limits = Object.fromEntries(
    SESSION_FILE_KINDS.map((kind) => [kind, SESSION_FILE_FORMATS[kind].maxBytes / MB]),
  );

  protected pick(kind: SessionFileKind, picker: HTMLInputElement): void {
    const files = [...(picker.files ?? [])];
    // So that the same file can be picked again.
    picker.value = '';
    for (const file of files) this.store.add(kind, file);
  }

  protected drop(id: number): void {
    this.store.drop(id);
    // The button is gone with the file.
    this.host.nativeElement.querySelector<HTMLElement>('.kinds button')?.focus();
  }
}
