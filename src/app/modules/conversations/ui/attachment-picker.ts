import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormResetEvent } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiFieldError } from '@core';
import { ErrorKey } from '@shared';
import { filter, switchMap } from 'rxjs';
import {
  ATTACHMENT_MAX_BYTES,
  AttachmentKind,
  MAX_FILES_PER_MESSAGE,
  MB,
} from '../data-access/models';
import { ownErrorKey } from './error-key';
import { FileSize } from './file-size';
import { focusMover } from './focus';
import { isolated } from './isolated';

/** The formats the API takes, by the names browsers give their types (and their aliases) and by extension. */
const FORMATS: Record<AttachmentKind, { types: string[]; extensions: string[] }> = {
  Image: {
    types: ['image/png', 'image/jpeg', 'image/webp'],
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
  },
  Pdf: { types: ['application/pdf', 'application/x-pdf'], extensions: ['.pdf'] },
  Audio: {
    types: [
      ...['audio/mpeg', 'audio/mp3', 'audio/x-mp3', 'audio/x-mpeg'],
      ...['audio/mp4', 'audio/m4a', 'audio/x-m4a'],
      ...['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
      ...['audio/ogg', 'application/ogg', 'audio/opus'],
      'audio/webm',
    ],
    extensions: ['.mp3', '.m4a', '.wav', '.ogg', '.oga', '.opus', '.weba'],
  },
  Video: {
    types: ['video/mp4', 'video/quicktime', 'video/webm'],
    extensions: ['.mp4', '.mov', '.webm'],
  },
};
const KINDS = Object.keys(FORMATS) as AttachmentKind[];

/** What kind of file it looks like: by its type when that is a known one, otherwise by its extension. The API decides
 * from the content. */
function kindOf(file: File): AttachmentKind | null {
  const type = file.type.toLowerCase();
  const extension = /\.[^.]+$/.exec(file.name.toLowerCase())?.[0] ?? '';
  return (
    KINDS.find((kind) => FORMATS[kind].types.includes(type)) ??
    KINDS.find((kind) => FORMATS[kind].extensions.includes(extension)) ??
    null
  );
}

/** The files that go with a message, or with `photo` one image: picked one or more at a time, listed with their size,
 * removable before sending.
 * Files over the limits are refused here and never reach the control. */
@Component({
  selector: 'app-attachment-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIconButton, MatIcon, FileSize],
  template: `
    @if (files().length) {
      <ul>
        @for (file of files(); track file) {
          <li>
            <bdi class="name">{{ file.name }}</bdi>
            <app-file-size [bytes]="file.size" />
            <button
              matIconButton
              type="button"
              [disabled]="disabled()"
              [attr.aria-label]="'conversations.files.remove' | transloco: { name: file.name }"
              (click)="remove(file)"
            >
              <mat-icon svgIcon="close" />
            </button>
          </li>
        }
      </ul>
    }
    @if (problems().length) {
      <div class="problems" role="alert">
        @for (p of problems(); track $index) {
          <p>{{ p.key | transloco: p.params }}</p>
        }
      </div>
    }
    <input
      #picker
      type="file"
      hidden
      [multiple]="!photo()"
      [accept]="accept()"
      (change)="pick(picker)"
    />
    <button
      matButton="outlined"
      class="attach"
      type="button"
      [attr.aria-describedby]="limitsId()"
      [disabled]="disabled()"
      (click)="picker.click()"
    >
      <mat-icon [svgIcon]="photo() ? 'add_a_photo' : 'attach_file'" />
      {{ texts() + '.attach' | transloco }}
    </button>
    <p class="hint" [id]="limitsId()">{{ texts() + '.hint' | transloco: limits }}</p>
  `,
  styles: `
    ul {
      list-style: none;
      margin: 0 0 8px;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .name {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    li button {
      margin-inline-start: auto;
      flex: none;
    }
    .problems {
      margin-block-end: 8px;
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
    .problems p {
      margin: 0;
    }
    .hint {
      margin: 4px 0 0;
      font-size: 12px;
      color: var(--color-text-muted);
    }
  `,
})
export class AttachmentPicker {
  readonly control = input.required<FormControl<File[]>>();
  /** While the message is being sent. */
  readonly disabled = input(false);
  /** Takes one image and nothing else. */
  readonly photo = input(false);
  /** Of the text with the limits, for a page with more than one picker. */
  readonly limitsId = input('attachment-limits');

  private readonly moveFocus = focusMover();

  protected readonly texts = computed(() =>
    this.photo() ? 'conversations.files.photo' : 'conversations.files',
  );
  protected readonly accept = computed(() =>
    KINDS.filter((kind) => kind === 'Image' || !this.photo())
      .flatMap((kind) => [...FORMATS[kind].types, ...FORMATS[kind].extensions])
      .join(','),
  );
  protected readonly limits = {
    count: MAX_FILES_PER_MESSAGE,
    image: ATTACHMENT_MAX_BYTES.Image / MB,
    pdf: ATTACHMENT_MAX_BYTES.Pdf / MB,
    audio: ATTACHMENT_MAX_BYTES.Audio / MB,
    video: ATTACHMENT_MAX_BYTES.Video / MB,
  };

  private readonly events$ = toObservable(this.control).pipe(switchMap((c) => c.events));
  private readonly event = toSignal(this.events$);
  protected readonly files = computed(() => {
    this.event();
    return this.control().value;
  });

  /** Why files of the last pick were refused. */
  private readonly refused = signal<ErrorKey[]>([]);
  protected readonly problems = computed(() => {
    this.event();
    const fromApi: ApiFieldError | undefined = this.control().errors?.['api'];
    if (!fromApi) return this.refused();
    return [
      ownErrorKey(fromApi.code, fromApi.args) ?? { key: fromApi.code, params: {} },
      ...this.refused(),
    ];
  });

  constructor() {
    this.events$
      .pipe(
        filter((e) => e instanceof FormResetEvent),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refused.set([]));
  }

  protected pick(picker: HTMLInputElement): void {
    const picked = [...(picker.files ?? [])];
    // So the same file can be picked again after it was removed.
    picker.value = '';
    if (!picked.length) return;

    const files = [...this.control().value];
    const refused: ErrorKey[] = [];
    const photo = this.photo();
    const most = photo ? 1 : MAX_FILES_PER_MESSAGE;
    let tooMany = false;
    for (const file of picked) {
      const kind = kindOf(file);
      const params = { name: isolated(file.name) };
      if (!kind || (photo && kind !== 'Image')) {
        const key = photo ? 'conversations.files.photo.type' : 'conversations.files.refused.type';
        refused.push({ key, params });
      } else if (file.size > ATTACHMENT_MAX_BYTES[kind]) {
        refused.push({
          key: 'conversations.files.refused.too_large',
          params: { ...params, maxMb: ATTACHMENT_MAX_BYTES[kind] / MB },
        });
      } else if (files.length === most) {
        tooMany = true;
      } else {
        files.push(file);
      }
    }
    if (tooMany) {
      refused.push(
        photo
          ? { key: 'conversations.files.photo.one', params: {} }
          : { key: 'conversations.errors.attachments.too_many', params: { maxFiles: most } },
      );
    }
    this.refused.set(refused);
    this.control().setValue(files);
  }

  protected remove(file: File): void {
    const files = this.control().value;
    const index = files.indexOf(file);
    this.refused.set([]);
    this.control().setValue(files.filter((f) => f !== file));
    this.moveFocus(
      (host) =>
        host.querySelectorAll<HTMLElement>('li button')[index] ??
        host.querySelector<HTMLElement>('.attach'),
    );
  }
}
