import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  ErrorKey,
  FormField,
  guardianNames,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { ActivityRequest, RequestedActivity, TEXT_MAX_LENGTH } from '../data-access/models';
import { AttachmentPicker } from '../ui/attachment-picker';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover } from '../ui/focus';
import { isolated } from '../ui/isolated';
import { SentTextPipe } from '../ui/sent-text';
import { Attachment } from './attachment';

/** One activity: what to do, by when, and whether it was done. A guardian marks it done here, with a note and a photo if
 * they like, and any guardian takes the mark off. There is nothing to say about how well it went. */
@Component({
  selector: 'app-activity-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    Attachment,
    AttachmentPicker,
    FormField,
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    SentTextPipe,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let a = activity();
    <h3 dir="auto" [id]="'activity-' + a.id">
      <bdi>{{ a.objective | sentText }}</bdi>
    </h3>
    <p class="instruction">
      <span class="muted">{{ 'conversations.activities.instruction' | transloco }}</span>
      <span class="text" dir="auto"
        ><bdi>{{ a.instruction | sentText }}</bdi></span
      >
    </p>
    @if (a.dueOn) {
      <p class="muted">
        {{ 'conversations.activities.by' | transloco: { date: (a.dueOn | appDate) } }}
      </p>
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
    }
    @if (a.done; as done) {
      <div class="done">
        <p class="by" tabindex="-1">
          <mat-icon svgIcon="check_circle" aria-hidden="true" />
          <span>
            <app-sentence
              key="conversations.activities.doneBy"
              [params]="{ name: doneBy() }"
            />&ngsp;<time dir="ltr" [attr.datetime]="done.at">{{
              done.at | appDate: 'datetime'
            }}</time>
          </span>
        </p>
        @if (done.note) {
          <p class="text" dir="auto">{{ done.note }}</p>
        }
        @if (done.photo; as photo) {
          <app-conversation-attachment [conversationId]="conversationId()" [attachment]="photo" />
        }
        @if (canMark()) {
          <button
            matButton="outlined"
            class="undo tall"
            type="button"
            [appWaits]="busy()"
            [attr.aria-describedby]="'activity-' + a.id"
            (click)="undo(done.id)"
          >
            <mat-icon svgIcon="undo" />{{ 'conversations.activities.undo' | transloco }}
          </button>
        }
      </div>
    } @else if (canMark()) {
      @if (marking()) {
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <p class="muted">{{ 'conversations.activities.extra' | transloco }}</p>
          <app-form-field
            [label]="'conversations.activities.note' | transloco"
            [for]="'note-' + a.id"
            [control]="form.controls.note"
          >
            <mat-form-field>
              <textarea
                matInput
                class="note"
                rows="3"
                dir="auto"
                formControlName="note"
                [id]="'note-' + a.id"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-attachment-picker
            [control]="form.controls.files"
            [photo]="true"
            [disabled]="busy()"
            [limitsId]="'photo-limits-' + a.id"
          />
          <div class="buttons">
            <button
              matButton="outlined"
              class="tall"
              type="button"
              [appWaits]="busy()"
              (click)="cancel()"
            >
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" class="save tall" type="submit" [appWaits]="busy()">
              {{ 'conversations.activities.save' | transloco }}
            </button>
          </div>
        </form>
      } @else {
        <button
          matButton="filled"
          class="mark tall"
          type="button"
          [attr.aria-describedby]="'activity-' + a.id"
          (click)="start()"
        >
          <mat-icon svgIcon="check" />{{ 'conversations.activities.done' | transloco }}
        </button>
      }
    }
  `,
  styles: `
    :host,
    form,
    .done {
      display: grid;
      gap: 8px;
    }
    form {
      gap: 12px;
    }
    h3,
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    h3 {
      font-size: 14px;
      font-weight: 700;
    }
    .instruction {
      display: grid;
      gap: 4px;
    }
    .text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .by {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 500;
    }
    .by mat-icon {
      flex: none;
      color: var(--color-success);
    }
    time {
      white-space: nowrap;
      font-weight: 400;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
    /* For a thumb. */
    .tall {
      min-block-size: 48px;
    }
    .undo {
      justify-self: start;
    }
    .mark {
      justify-self: start;
      min-inline-size: 10rem;
    }
    @media (max-width: 760px) {
      .mark {
        justify-self: stretch;
      }
      .buttons button {
        flex: 1;
      }
    }
  `,
})
export class ActivityItem {
  private readonly api = inject(ConversationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly nameOf = guardianNames();
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly moveFocus = focusMover();

  readonly conversationId = input.required<string>();
  readonly activity = input.required<RequestedActivity>();
  readonly canMark = input.required<boolean>();
  readonly changed = output<RequestedActivity>();
  /** What is shown is not what the API has. */
  readonly outdated = output<void>();

  /** The note and the photo are asked for. */
  protected readonly marking = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({
    note: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(TEXT_MAX_LENGTH),
    }),
    files: new FormControl<File[]>([], { nonNullable: true }),
  });
  protected readonly doneBy = computed(() => {
    const { done } = this.activity();
    return done ? isolated(this.nameOf(done.by)) : '';
  });

  protected start(): void {
    this.error.set(null);
    this.marking.set(true);
    // Not into the note, which would open the keyboard of a phone over the button.
    this.moveFocus((host) => host.querySelector<HTMLElement>('.save'), { preventScroll: true });
  }

  protected cancel(): void {
    this.close();
    this.error.set(null);
    this.moveFocus((host) => host.querySelector<HTMLElement>('.mark'));
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const { note, files } = this.form.getRawValue();
    // Not cut off when the page is left: that would abort the request.
    this.api.markDone(this.conversationId(), this.activity().id, note.trim(), files).subscribe({
      next: (activity) => {
        this.notifications.success('conversations.activities.saved');
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.close();
        this.changed.emit(activity);
        this.moveFocus((host) => host.querySelector<HTMLElement>('.by'));
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.error.set(applyFormErrors(this.form, e, silentErrorKey));
        // Somebody was first, or the IEP has ended: the note is kept until the page shows it.
        if (e.status === 404 || e.status === 409) this.outdated.emit();
      },
    });
  }

  protected async undo(markId: string): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.activities.undoTitle',
      messageKey: 'conversations.activities.undoMessage',
      acceptKey: 'conversations.activities.undo',
    });
    if (!confirmed || this.busy() || this.destroyRef.destroyed) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.removeDoneMark(this.conversationId(), markId).subscribe({
      next: () => {
        this.notifications.success('conversations.activities.undone');
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.changed.emit({ ...this.activity(), done: null });
        this.moveFocus((host) => host.querySelector<HTMLElement>('.mark'));
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.error.set(silentErrorKey(e));
        if (e.status === 404 || e.status === 409) this.outdated.emit();
      },
    });
  }

  private close(): void {
    this.marking.set(false);
    this.form.reset();
  }
}

/** What an activity request asks of the guardians, above its messages. */
@Component({
  selector: 'app-activity-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, ActivityItem],
  template: `
    @let r = request();
    <section class="card" aria-labelledby="activities-title">
      <h2 id="activities-title" class="card-title">
        {{ 'conversations.activities.title' | transloco }}
      </h2>
      @if (r.isIepEnded) {
        <p class="ended muted">{{ 'conversations.activities.ended' | transloco }}</p>
      }
      <ul>
        @for (a of r.activities; track a.id) {
          <li>
            <app-activity-item
              [conversationId]="conversationId()"
              [activity]="a"
              [canMark]="r.canMark"
              (changed)="changed.emit($event)"
              (outdated)="outdated.emit()"
            />
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 16px;
    }
    .card-title,
    .ended {
      margin: 0;
    }
    .ended {
      margin-block-start: 8px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      padding-block: 16px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    li:last-child {
      padding-block-end: 0;
    }
  `,
})
export class ActivityList {
  readonly conversationId = input.required<string>();
  readonly request = input.required<ActivityRequest>();
  readonly changed = output<RequestedActivity>();
  readonly outdated = output<void>();
}
