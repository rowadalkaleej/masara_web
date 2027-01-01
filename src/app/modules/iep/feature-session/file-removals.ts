import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  FILE_OPENINGS_DIALOG,
  FileAccess,
  FileOpeningsData,
  FileOpeningsDialog,
  StoredFile,
  Tag,
  TextLangDirective,
  Sentence,
} from '@shared';
import { iepErrorKey } from '../data-access/iep.store';
import type { SessionFileRemoval } from '../data-access/session-file-models';
import { SessionFilesApi } from '../data-access/session-files.api';
import type { IepSessionRecord } from '../data-access/session-models';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe } from '../ui/iep-ui';

/** Which kind of file is to go, who said so and when, and why. */
@Component({
  selector: 'app-removal-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepPersonPipe,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let r = removal();
    <p class="muted">
      {{ 'iep.record.files.kinds.' + r.kind | transloco }} ·
      <app-sentence
        [key]="'iep.record.files.' + (r.status === 'Applied' ? 'removedBy' : 'removalBy')"
        [params]="{
          name: (r.by | iepPerson | iepIsolated),
          at: (r.at | appDate: 'datetime' | iepIsolated),
        }"
      />
    </p>
    <p>
      {{ 'iep.actions.reason' | transloco }}: <bdi class="text">{{ r.reason }}</bdi>
    </p>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        gap: 4px;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class RemovalText {
  readonly removal = input.required<
    Pick<SessionFileRemoval, 'kind' | 'by' | 'at' | 'reason'> &
      Partial<Pick<SessionFileRemoval, 'status'>>
  >();
}

/** What became of the removals that nobody has to decide on any more. Closed at first. */
@Component({
  selector: 'app-past-removals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepPersonPipe,
    MatButton,
    RemovalText,
    StoredFile,
    Tag,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <details>
      <summary>{{ 'iep.record.files.past' | transloco: { n: removals().length } }}</summary>
      <ol>
        @for (r of past(); track r.id) {
          <li>
            <app-tag [tone]="r.status === 'Rejected' ? 'neutral' : 'information'">{{
              'iep.record.files.outcomes.' + r.status | transloco
            }}</app-tag>
            <app-removal-text [removal]="r" />
            @if (r.decidedAt; as at) {
              <p class="muted">
                @if (r.decidedBy) {
                  <app-sentence
                    key="iep.record.changes.decidedBy"
                    [params]="{
                      name: (r.decidedBy | iepPerson | iepIsolated),
                      at: (at | appDate: 'datetime' | iepIsolated),
                    }"
                  />
                } @else {
                  {{ 'iep.history.bySystem' | transloco }} ·
                  <bdi>{{ at | appDate: 'datetime' }}</bdi>
                }
              </p>
            }
            @if (r.rejectReason || r.rejectCode) {
              <p>
                {{ 'iep.record.changes.rejectReason' | transloco }}:
                @if (r.rejectReason) {
                  <bdi class="text">{{ r.rejectReason }}</bdi>
                } @else {
                  {{ 'iep.rejectCodes.' + r.rejectCode | transloco }}
                }
              </p>
            }
            @if (r.access; as file) {
              <app-stored-file [file]="file" />
            } @else if (r.status !== 'Rejected' && session().canSetGuardianView) {
              <button matButton type="button" (click)="showOpenings(r)">
                {{ 'common.files.openings.show' | transloco }}
              </button>
            }
          </li>
        }
      </ol>
    </details>
  `,
  styles: [
    IEP_STYLES,
    `
      summary {
        min-block-size: 44px;
        align-content: center;
        font-weight: 700;
        color: var(--color-primary-ink);
        cursor: pointer;
      }
      ol {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: grid;
        justify-items: start;
        gap: 4px;
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class PastRemovals {
  private readonly api = inject(SessionFilesApi);
  private readonly dialog = inject(MatDialog);

  readonly removals = input.required<readonly SessionFileRemoval[]>();
  readonly session = input.required<IepSessionRecord>();

  /** With the way to the file, for who still opens it. */
  protected readonly past = computed(() => {
    const { id } = this.session();
    return this.removals().map((r) => ({
      ...r,
      access:
        r.fileName === null
          ? null
          : ({
              id: r.fileId,
              fileName: r.fileName,
              read: () => this.api.file(id, r.fileId),
              openings: () => this.api.openings(id, r.fileId),
              errorKey: iepErrorKey,
            } satisfies FileAccess),
    }));
  });

  /** Of a file whose content is gone: the log stays, and its name does not. */
  protected showOpenings({ fileId }: SessionFileRemoval): void {
    const { id } = this.session();
    this.dialog.open<FileOpeningsDialog, FileOpeningsData>(FileOpeningsDialog, {
      ...FILE_OPENINGS_DIALOG,
      data: {
        fileName: null,
        load: () => this.api.openings(id, fileId),
        errorKey: iepErrorKey,
      },
    });
  }
}
