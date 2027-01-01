import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  FileAccess,
  FilePicker,
  FormField,
  HasUnsavedChanges,
  SCAN_FILE_ACCEPT,
  StoredFile,
  scanFileProblem,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IepFile } from '../data-access/accommodation-models';
import { FileKind, IepApi } from '../data-access/iep.api';
import { IepStore, iepErrorKey } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';

/** Where the texts of each kind of file are, those of its errors, and the one for a file that is gone. */
const KEYS: Record<FileKind, { texts: string; errors: string; gone: string }> = {
  classTimetable: {
    texts: 'iep.classTimetable',
    errors: 'iep.errors.class_timetable',
    gone: 'iep.errors.class_timetable.not_found',
  },
  signedCopy: {
    texts: 'iep.teamMeeting.copy',
    errors: 'iep.errors.team_meeting',
    gone: 'iep.errors.team_meeting.copy_not_found',
  },
  reviewFile: {
    texts: 'iep.reviews.file',
    errors: 'iep.errors.reviews',
    gone: 'iep.errors.reviews.file_not_found',
  },
};
/** The ids of the fields. The id of what the file belongs to follows, when an IEP can have several. */
const INPUTS: Record<FileKind, string> = {
  classTimetable: 'class-timetable',
  signedCopy: 'signed-copy',
  reviewFile: 'review-file',
};

/** One file, the one the IEP has now or one that was replaced. */
@Component({
  selector: 'app-attached-file-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, IepPersonPipe, StoredFile, TextLangDirective],
  template: `
    @let f = file();
    @let texts = keys().texts;
    <dl class="fields">
      <dt>{{ texts + '.file' | transloco }}</dt>
      <dd><app-stored-file [file]="stored()" /></dd>
      <dt>{{ texts + '.attachedBy' | transloco }}</dt>
      <dd>
        <bdi>{{ f.attachedBy | iepPerson }}</bdi> ·
        <bdi>{{ f.attachedAt | appDate: 'datetime' }}</bdi>
      </dd>
      @if (f.replacedAt) {
        <dt>{{ texts + '.replacedAt' | transloco }}</dt>
        <dd>
          <bdi>{{ f.replacedAt | appDate: 'datetime' }}</bdi>
        </dd>
      }
    </dl>
  `,
  styles: IEP_STYLES,
})
export class AttachedFileRecord {
  private readonly api = inject(IepApi);

  readonly kind = input.required<FileKind>();
  readonly iepId = input.required<string>();
  readonly file = input.required<IepFile>();
  readonly canSeeOpenings = input.required<boolean>();

  protected readonly keys = computed(() => KEYS[this.kind()]);
  protected readonly stored = computed<FileAccess>(() => {
    const { id, fileName } = this.file();
    const [iepId, kind, { gone }] = [this.iepId(), this.kind(), this.keys()];
    return {
      id,
      fileName,
      read: () => this.api.file(iepId, kind, id),
      openings: this.canSeeOpenings() ? () => this.api.fileOpenings(iepId, kind, id) : null,
      // The error body of a file request is not read as JSON, so its code is lost: go by the status.
      errorKey: (e) => (e.status === 404 ? gone : iepErrorKey(e)),
    };
  });
}

/**
 * A file of the IEP that can be replaced, inside a card. Every reader of the IEP opens it, and whoever may edit the IEP attaches
 * one. The API gives the ones that were replaced only to who may open them, who also see who opened a file.
 */
@Component({
  selector: 'app-attached-file',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AttachedFileRecord,
    FilePicker,
    FormField,
    IepNonePipe,
    MatButton,
    WaitsDirective,
  ],
  template: `
    @let now = file();
    @let texts = keys().texts;
    @let before = earlier();
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (now) {
      <app-attached-file-record
        [kind]="kind()"
        [iepId]="iepId()"
        [file]="now"
        [canSeeOpenings]="!!before"
      />
    } @else {
      <p class="muted">{{ texts + '.none' | iepNone | transloco }}</p>
    }
    @if (canEdit()) {
      <form (submit)="$event.preventDefault(); save()" novalidate>
        @if (now) {
          <p class="muted">{{ texts + '.replaceHint' | transloco }}</p>
        }
        <app-form-field
          [label]="texts + (now ? '.newFile' : '.file') | transloco"
          [for]="inputId()"
          [hint]="'common.files.scanHint' | transloco"
          [control]="control"
        >
          <app-file-picker
            [inputId]="inputId()"
            [control]="control"
            [fileName]="control.value?.name"
            [accept]="accept"
          />
        </app-form-field>
        <div class="form-actions">
          <button matButton="outlined" type="submit" [appWaits]="store.busy()">
            {{ texts + (now ? '.replace' : '.attach') | transloco }}
          </button>
        </div>
      </form>
    }
    @if (before?.length) {
      <div class="earlier">
        <h3>{{ texts + '.earlier' | transloco }}</h3>
        <ul>
          @for (f of before; track f.id) {
            <li>
              <app-attached-file-record
                [kind]="kind()"
                [iepId]="iepId()"
                [file]="f"
                [canSeeOpenings]="true"
              />
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 12px;
      }
      form,
      .earlier {
        margin-block-start: 16px;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
    `,
  ],
})
export class AttachedFile implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly kind = input.required<FileKind>();
  readonly iepId = input.required<string>();
  /** The one the IEP has now. */
  readonly file = input.required<IepFile | null>();
  /** Those that were replaced, the newest first. Null for who may not open them. */
  readonly earlier = input.required<readonly IepFile[] | null>();
  readonly canEdit = input.required<boolean>();
  /** The id of what the file belongs to, when an IEP can have several. */
  readonly of = input('');
  /** Whether it can still be attached to an IEP that was read again. */
  readonly stillShown = input<(iep: Iep) => boolean>((iep) => iep.canEdit);

  protected readonly keys = computed(() => KEYS[this.kind()]);
  protected readonly inputId = computed(() => {
    const [id, of] = [INPUTS[this.kind()], this.of()];
    return of ? `${id}-${of}` : id;
  });
  protected readonly accept = SCAN_FILE_ACCEPT;
  protected readonly error = signal<string | null>(null);
  protected readonly control = new FormControl<File | null>(null, [
    Validators.required,
    ({ value }) => {
      const problem = value && scanFileProblem(value as File);
      return problem ? { api: { code: `${this.keys().errors}.${problem}` } } : null;
    },
  ]);

  hasUnsavedChanges(): boolean {
    return this.canEdit() && !!this.control.value;
  }

  protected save(): void {
    this.control.markAsTouched();
    const file = this.control.value;
    if (!file || this.control.invalid) return;
    this.error.set(null);
    this.store.save((iep) => this.api.attachFile(iep, this.kind(), this.of(), file), {
      done: () => this.control.reset(),
      refused: (key) => this.error.set(key),
      stillShown: this.stillShown(),
    });
  }
}
