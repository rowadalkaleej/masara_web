import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  ErrorKey,
  FormField,
  GuardianNamePipe,
  guardianNames,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { Observable, map, pairwise } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationMessage, MessageReader } from '../data-access/models';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover } from '../ui/focus';
import { Address, AddressedPipe } from '../ui/address';
import { isolated } from '../ui/isolated';
import { messageTextControl } from '../ui/text-control';
import { Attachment } from './attachment';

type EditForm = FormGroup<{ text: FormControl<string> }>;

/** Whether nothing happened to the message between two readings of it. Its files stay as they were sent. */
function isSame(before: ConversationMessage, now: ConversationMessage): boolean {
  return before.state === now.state && before.text === now.text && before.editedAt === now.editedAt;
}

/** One message: who wrote it and when, its text and files, and what the reader may do to it. A deleted or hidden one
 * is a line in its place. */
@Component({
  selector: 'app-conversation-message',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Takes the focus when the button that had it is gone with the text.
  host: { tabindex: '-1' },
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AddressedPipe,
    AppDatePipe,
    GuardianNamePipe,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    Attachment,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let m = message();
    <div class="by" [id]="'by-' + m.id">
      <strong
        ><bdi>{{ m.author | guardianName }}</bdi></strong
      >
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
    @if (editLost(); as state) {
      <div class="alert alert-warning" role="alert">
        {{ 'conversations.message.editLost.' + state | addressed | transloco }}
      </div>
    }
    @if (m.state === 'Deleted') {
      <p class="gone muted">{{ 'conversations.message.deleted' | transloco }}</p>
    } @else if (m.state === 'Hidden') {
      <p class="gone muted">{{ 'conversations.message.hidden' | transloco }}</p>
    } @else {
      @if (editing(); as form) {
        <form [formGroup]="form" (ngSubmit)="save(form)" novalidate>
          @if (changedMeanwhile()) {
            <div class="alert alert-warning" role="alert">
              <div>
                {{ 'conversations.message.changedMeanwhile' | addressed | transloco }}
                <p class="text" dir="auto">{{ m.text || '—' }}</p>
              </div>
            </div>
          }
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
            <button matButton="outlined" type="button" [appWaits]="busy()" (click)="closeEdit()">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [appWaits]="busy()">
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
            <button
              matButton
              class="edit"
              type="button"
              [appWaits]="busy()"
              [attr.aria-describedby]="'by-' + m.id"
              (click)="edit()"
            >
              {{ 'conversations.message.edit' | transloco }}
            </button>
            <button
              matButton
              type="button"
              [appWaits]="busy()"
              [attr.aria-describedby]="'by-' + m.id"
              (click)="delete()"
            >
              {{ 'conversations.message.delete' | transloco }}
            </button>
          }
          @if (canHide()) {
            <button
              matButton
              type="button"
              [appWaits]="busy()"
              [attr.aria-describedby]="'by-' + m.id"
              (click)="hide()"
            >
              {{ 'conversations.message.hide' | transloco }}
            </button>
          }
        </div>
      }
    }
    @if (error(); as e) {
      @let why = e.key | addressed;
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="why" [params]="e.params" />
      </div>
    }
    @if (showReaders()) {
      @for (r of m.readBy; track r.userId) {
        <p class="read muted">
          <app-sentence
            key="conversations.message.readBy"
            [params]="{ name: nameOf(r) }"
          />&ngsp;<time dir="ltr" [attr.datetime]="r.readAt">{{
            r.readAt | appDate: 'datetime'
          }}</time>
        </p>
      }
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
    .read {
      margin: 4px 0 0;
      font-size: 12px;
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
  private readonly address = inject(Address, { optional: true });
  private readonly api = inject(ConversationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly guardianName = guardianNames();
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly moveFocus = focusMover();

  readonly conversationId = input.required<string>();
  readonly message = input.required<ConversationMessage>();
  /** Written by the signed-in user. */
  readonly own = input(false);
  readonly canHide = input(false);
  /** Whether the person may know who read it: never on a guardian's page. */
  readonly showReaders = input(false);
  /** Goes up when the person asks for the conversation again, which puts away what is said here. */
  readonly asked = input(0);

  /** The message as it is after an edit, delete or hide. */
  readonly changed = output<ConversationMessage>();
  /** Someone else deleted or hid it meanwhile: what is shown is out of date. */
  readonly outdated = output<void>();

  protected readonly editing = signal<EditForm | null>(null);
  /** The text was edited elsewhere since this edit began; the newer one is shown beside it. */
  protected readonly changedMeanwhile = signal(false);
  /** What happened to the message while it was being edited here, when that ended the edit. */
  protected readonly editLost = signal<'Deleted' | 'Hidden' | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);

  constructor() {
    // Together, so that what the person asked for is put away before what the answer brings is said.
    toObservable(computed(() => ({ message: this.message(), asked: this.asked() })))
      .pipe(pairwise(), takeUntilDestroyed())
      .subscribe(([before, now]) => {
        if (now.asked !== before.asked) this.clearNotices();
        if (!isSame(before.message, now.message)) this.reloaded(before.message, now.message);
      });
  }

  protected nameOf({ name, nameEn }: MessageReader): string {
    const who = name === null ? null : { fullName: name, fullNameEn: nameEn };
    return isolated(this.guardianName(who));
  }

  private clearNotices(): void {
    this.error.set(null);
    this.editLost.set(null);
  }

  /** The message itself changed. The conversation is read again for every change in it, and the others are no reason to
   * take away what is said here. */
  private reloaded(before: ConversationMessage, now: ConversationMessage): void {
    this.clearNotices();
    const form = this.editing();
    const gone = now.state === 'Deleted' || now.state === 'Hidden' ? now.state : null;
    if (!form) {
      // The button that has the focus is about to go with the text.
      if (gone && this.host.contains(document.activeElement)) {
        this.moveFocus((host) => host, { preventScroll: true });
      }
      return;
    }
    if (gone) {
      this.editing.set(null);
      this.editLost.set(gone);
      this.moveFocus((host) => host);
    } else if (now.text !== before.text) {
      // Nothing to warn about when it is the same text as typed here.
      this.changedMeanwhile.set(now.text !== form.getRawValue().text.trim());
    }
  }

  protected edit(): void {
    const control = messageTextControl(() => this.message().attachments.length > 0);
    control.setValue(this.message().text ?? '');
    this.error.set(null);
    this.changedMeanwhile.set(false);
    this.editing.set(new FormGroup({ text: control }));
    this.moveFocus((host) => host.querySelector('textarea'));
  }

  protected closeEdit(): void {
    this.editing.set(null);
    this.moveFocus((host) => host.querySelector<HTMLElement>('.edit'));
  }

  private toKey(key: string): string {
    return this.address?.key(key) ?? key;
  }

  protected save(form: EditForm): void {
    form.markAllAsTouched();
    if (form.invalid) return;
    const text = form.getRawValue().text.trim();
    if (text === this.message().text) {
      this.closeEdit();
      return;
    }
    const request = this.api.edit(this.conversationId(), this.message().id, text);
    this.change(request, this.toKey('conversations.message.editDone'), form);
  }

  protected async delete(): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: this.toKey('conversations.message.deleteTitle'),
      messageKey: this.toKey('conversations.message.deleteMessage'),
      acceptKey: 'conversations.message.delete',
      danger: true,
    });
    if (!confirmed) {
      this.cancelled();
      return;
    }
    const request = this.api.delete(this.conversationId(), this.message().id);
    this.remove(request, 'Deleted', this.toKey('conversations.message.deleteDone'));
  }

  protected async hide(): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.message.hideTitle',
      messageKey: 'conversations.message.hideMessage',
      acceptKey: 'conversations.message.hide',
      danger: true,
    });
    if (!confirmed) {
      this.cancelled();
      return;
    }
    const request = this.api.hide(this.conversationId(), this.message().id);
    this.remove(request, 'Hidden', 'conversations.message.hideDone');
  }

  /** The dialog gave the focus back to the button, which is gone when the message was deleted or hidden meanwhile. */
  private cancelled(): void {
    if (this.destroyRef.destroyed) return;
    const { state } = this.message();
    if (state === 'Deleted' || state === 'Hidden') {
      this.moveFocus((host) => host, { preventScroll: true });
    }
  }

  private remove(request: Observable<void>, state: 'Deleted' | 'Hidden', doneKey: string): void {
    const message = this.message();
    this.change(
      request.pipe(map(() => ({ ...message, state, text: null, attachments: [] }))),
      doneKey,
    );
  }

  private change(request: Observable<ConversationMessage>, doneKey: string, form?: EditForm): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    // Not cut off when the page is left: that would abort the request.
    request.subscribe({
      next: (message) => {
        this.notifications.success(doneKey);
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        if (form) {
          this.closeEdit();
        } else {
          this.moveFocus((host) => host);
        }
        this.changed.emit(message);
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.error.set(form ? applyFormErrors(form, e, silentErrorKey) : silentErrorKey(e));
        if (e.status === 404 || e.status === 409) this.outdated.emit();
      },
    });
  }
}
