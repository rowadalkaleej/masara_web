import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective, TextLangDirective } from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationAttachment } from '../data-access/models';
import { AddressedPipe } from '../ui/address';
import { FileSize } from '../ui/file-size';
import { focusMover } from '../ui/focus';
import { ImageDialog, ImageDialogData } from './image-dialog';

/**
 * A file of a message, read through the API with the user's token (a link or an <img src> cannot send it) and kept as
 * an object URL while it is shown. Images load at once; the rest only when asked, to spare a phone's data.
 */
@Component({
  selector: 'app-conversation-attachment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AddressedPipe,
    TranslocoPipe,
    MatButton,
    MatIcon,
    FileSize,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let file = attachment();
    @if (url(); as u) {
      @if (file.kind === 'Image') {
        <button
          type="button"
          class="thumbnail"
          [attr.aria-label]="'conversations.files.open' | transloco: { name: file.fileName }"
          (click)="open(u)"
        >
          <img [src]="u" alt="" />
        </button>
      } @else if (playing() && file.kind === 'Audio') {
        <audio
          controls
          tabindex="0"
          autoplay
          [src]="u"
          [attr.aria-label]="file.fileName"
          (error)="unplayable()"
        ></audio>
      } @else if (playing() && file.kind === 'Video') {
        <video
          controls
          tabindex="0"
          autoplay
          playsinline
          [src]="u"
          [attr.aria-label]="file.fileName"
          (error)="unplayable()"
        ></video>
      }
    }
    <div class="file">
      <bdi class="name" [id]="'file-' + file.id">{{ file.fileName }}</bdi>
      <app-file-size [bytes]="file.size" />
      @if (file.kind !== 'Image') {
        @if (file.kind !== 'Pdf' && !playing()) {
          <button
            matButton
            type="button"
            [appWaits]="loading()"
            [attr.aria-describedby]="'file-' + file.id"
            (click)="play()"
          >
            <mat-icon svgIcon="play_arrow" />{{ 'conversations.files.play' | transloco }}
          </button>
        }
        <button
          matButton
          class="download"
          type="button"
          [appWaits]="loading()"
          [attr.aria-describedby]="'file-' + file.id"
          (click)="download()"
        >
          <mat-icon svgIcon="download" />{{ 'conversations.files.download' | transloco }}
        </button>
      }
      @if (loading()) {
        <span class="muted" role="status">{{ 'common.loading' | transloco }}</span>
      }
    </div>
    @if (problem(); as p) {
      <p class="problem" role="alert">
        {{ p | addressed | transloco }}
        @if (file.kind === 'Image') {
          <button class="link-button" type="button" (click)="load()">
            {{ 'conversations.retry' | transloco }}
          </button>
        }
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .thumbnail {
      display: block;
      padding: 0;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface-muted);
      overflow: hidden;
      cursor: zoom-in;
    }
    .thumbnail img {
      display: block;
      inline-size: 160px;
      block-size: 120px;
      object-fit: cover;
    }
    audio,
    video {
      display: block;
      inline-size: 100%;
      max-inline-size: 28rem;
    }
    video {
      max-block-size: 20rem;
      background: #000;
    }
    .file {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      font-size: 13px;
    }
    .name {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .problem {
      margin: 4px 0 0;
      font-size: 12px;
      color: var(--color-danger);
    }
  `,
})
export class Attachment implements OnInit {
  private readonly api = inject(ConversationsApi);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  private readonly moveFocus = focusMover();
  private openImage: MatDialogRef<ImageDialog> | null = null;

  readonly conversationId = input.required<string>();
  readonly attachment = input.required<ConversationAttachment>();

  protected readonly url = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly playing = signal(false);
  /** A translation key. */
  protected readonly problem = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => {
      // It shows the object URL released below.
      this.openImage?.close();
      const url = this.url();
      if (url) URL.revokeObjectURL(url);
    });
  }

  ngOnInit(): void {
    if (this.attachment().kind === 'Image') this.load();
  }

  /** Loads the file once, then hands its object URL to `use`. */
  protected load(use?: (url: string) => void): void {
    this.problem.set(null);
    const loaded = this.url();
    if (loaded) {
      use?.(loaded);
      return;
    }
    if (this.loading()) return;
    this.loading.set(true);
    this.api
      .attachment(this.conversationId(), this.attachment().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.loading.set(false);
          const url = URL.createObjectURL(blob);
          this.url.set(url);
          use?.(url);
        },
        error: (e: ApiError) => {
          this.loading.set(false);
          // The refusal comes as a blob too, so only its status can be read.
          this.problem.set(
            e.status === 404
              ? 'conversations.errors.attachments.not_found'
              : 'conversations.files.failed',
          );
        },
      });
  }

  protected open(url: string): void {
    const dialog = this.dialog.open<ImageDialog, ImageDialogData>(ImageDialog, {
      maxWidth: 'calc(100vw - 32px)',
      autoFocus: 'dialog',
      data: { url, name: this.attachment().fileName },
    });
    this.openImage = dialog;
    dialog.afterClosed().subscribe(() => (this.openImage = null));
  }

  protected play(): void {
    this.load(() => {
      this.playing.set(true);
      this.moveFocus((host) => host.querySelector<HTMLElement>('audio, video'));
    });
  }

  /** The browser does not know the format: the file can still be downloaded. */
  protected unplayable(): void {
    this.playing.set(false);
    this.problem.set('conversations.files.unplayable');
    this.moveFocus((host) => host.querySelector<HTMLElement>('.download'));
  }

  protected download(): void {
    this.load((url) => {
      const link = document.createElement('a');
      link.href = url;
      link.download = this.attachment().fileName;
      link.click();
    });
  }
}
