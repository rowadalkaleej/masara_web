import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { AppDatePipe, ConfirmService, ErrorKey, FormField, applyApiErrors } from '@shared';
import { Observable, map } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationMessage, TEXT_MAX_LENGTH } from '../data-access/models';
import { silentErrorKey } from '../ui/error-key';
import { textControl } from '../ui/text-control';
import { Attachment } from './attachment';

/** One message: who wrote it and when, its text and files, and what the reader may do to it. A deleted or hidden one
 * is a line in its place. */
@Component({
  selector: 'app-conversation-message',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    Attachment,
  ],
  template: `
    @let m = message();
    <div class="by">
      <strong>{{ author() }}</strong>
      <span class="muted">{{ 'conversations.roles.' + m.authorRole | transloco }}</span>
      <time class="muted" dir="ltr" [attr.datetime]="m.sentAt">{{
        m.sentAt | appDate: 'datetime'
      }}</time>
      @if (m.state === 'Edited') {
        <span class="muted">
          {{ 'conversations.message.edited' | transloco }}
          <time dir="ltr" [attr.datetime]="m.editedAt">{{ m.editedAt | appDate: 'datetime' }}</time>
        </span>
      }
    </div>
    @if (m.state === 'Deleted') {
      <p class="gone muted">{{ 'conversations.message.deleted' | transloco }}</p>
    } @else if (m.state === 'Hidden') {
      <p class="gone muted">{{ 'conversations.message.hidden' | transloco }}</p>
    } @else {
      @if (editing(); as form) {
        <form [formGroup]="form" (ngSubmit)="save(form)" novalidate>
          <app-form-field
            [label]="'conversations.message.text' | transloco"
            [for]="'edit-' + m.id"
            [required]="!m.attachments.length"
            [control]="form.controls.text"
          >
            <mat-form-field>
              <textarea
                matInput
                [id]="'edit-' + m.id"
                rows="4"
                formControlName="text"
                dir="auto"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <div class="form-actions">
            <button matButton="outlined" type="button" (click)="editing.set(null)">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [disabled]="busy()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      } @else if (m.text) {
        <p class="text" dir="auto">{{ m.text }}</p>
      }
      @if (m.attachments.length) {
        <div class="files">
          @for (file of m.attachments; track file.id) {
            <app-conversation-attachment [conversationId]="conversationId()" [attachment]="file" />
          }
        </div>
      }
      @if (!editing() && (own() || canHide())) {
        <div class="actions">
          @if (own()) {
            <button matButton type="button" [disabled]="busy()" (click)="edit()">
              {{ 'conversations.message.edit' | transloco }}
            </button>
            <button matButton type="button" [disabled]="busy()" (click)="delete()">
              {{ 'conversations.message.delete' | transloco }}
            </button>
          }
          @if (canHide()) {
            <button matButton type="button" [disabled]="busy()" (click)="hide()">
              {{ 'conversations.message.hide' | transloco }}
            </button>
          }
        </div>
      }
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .by {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
      font-size: 13px;
    }
    .text,
    .gone {
      margin: 4px 0 0;
    }
    .gone {
      font-style: italic;
    }
    .text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .files {
      display: grid;
      gap: 12px;
      margin-block-start: 8px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      /* The text of the first button lines up with the message. */
      margin-inline-start: -12px;
    }
    form {
      margin-block-start: 8px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .alert {
      margin-block: 8px 0;
    }
  `,
})
export class Message {
  private readonly api = inject(ConversationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly conversationId = input.required<string>();
  readonly message = input.required<ConversationMessage>();
  /** Written by the signed-in user. */
  readonly own = input(false);
  readonly canHide = input(false);

  /** The message as it is after an edit, delete or hide. */
  readonly changed = output<ConversationMessage>();
  /** Someone else deleted or hid it meanwhile: what is shown is out of date. */
  readonly outdated = output<void>();

  protected readonly author = computed(() => {
    const { fullName, fullNameEn } = this.message().author;
    return personName(this.language.code(), fullName, fullNameEn);
  });
  protected readonly editing = signal<FormGroup<{ text: FormControl<string> }> | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);

  protected edit(): void {
    const { text, attachments } = this.message();
    const control = attachments.length
      ? new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(TEXT_MAX_LENGTH)],
        })
      : textControl(TEXT_MAX_LENGTH);
    control.setValue(text ?? '');
    this.error.set(null);
    this.editing.set(new FormGroup({ text: control }));
    afterNextRender(() => this.host.nativeElement.querySelector('textarea')?.focus(), {
      injector: this.injector,
    });
  }

  protected save(form: FormGroup<{ text: FormControl<string> }>): void {
    form.markAllAsTouched();
    if (form.invalid) return;
    const text = form.getRawValue().text.trim();
    if (text === this.message().text) {
      this.editing.set(null);
      return;
    }
    this.change(this.api.edit(this.conversationId(), this.message().id, text), form);
  }

  protected async delete(): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.message.deleteTitle',
      messageKey: 'conversations.message.deleteMessage',
      acceptKey: 'conversations.message.delete',
      danger: true,
    });
    if (confirmed)
      this.remove(this.api.delete(this.conversationId(), this.message().id), 'Deleted');
  }

  protected async hide(): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.message.hideTitle',
      messageKey: 'conversations.message.hideMessage',
      acceptKey: 'conversations.message.hide',
      danger: true,
    });
    if (confirmed) this.remove(this.api.hide(this.conversationId(), this.message().id), 'Hidden');
  }

  private remove(request: Observable<void>, state: 'Deleted' | 'Hidden'): void {
    const message = this.message();
    this.change(request.pipe(map(() => ({ ...message, state, text: null, attachments: [] }))));
  }

  private change(
    request: Observable<ConversationMessage>,
    form?: FormGroup<{ text: FormControl<string> }>,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    // Not cut off when the page is left: that would abort the request.
    request.subscribe({
      next: (message) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.editing.set(null);
        this.changed.emit(message);
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        const shownInForm = form && e.errors?.length && !applyApiErrors(form, e).length;
        if (!shownInForm) this.error.set(silentErrorKey(e));
        if (e.status === 404 || e.status === 409) this.outdated.emit();
      },
    });
  }
}
