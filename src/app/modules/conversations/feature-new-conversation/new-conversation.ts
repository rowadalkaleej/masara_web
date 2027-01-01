import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import {
  ErrorKey,
  FormField,
  HasUnsavedChanges,
  PageHeader,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationStudent, TITLE_MAX_LENGTH } from '../data-access/models';
import { StudentChoice, StudentChooser } from '../feature-student-choice/student-choice';
import { AttachmentPicker } from '../ui/attachment-picker';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { messageControls, textControl } from '../ui/text-control';

/** Refusals for which the other pages have no words, or words for a guardian. */
const OWN_WORDS: Record<string, string> = {
  'conversations.questions.starting_not_allowed':
    'conversations.errors.questions.starting_not_allowed',
  'conversations.questions.student_not_found':
    'conversations.errors.activity_requests.student_not_found',
  'conversations.conversations.student_suspended': 'conversations.start.studentSuspended',
};

function startErrorKey(error: ApiError): ErrorKey {
  const key = OWN_WORDS[error.code];
  return key ? { key, params: {} } : silentErrorKey(error);
}

/** A Supervisor writes to the guardians of a student first. Every guardian with access reads it, so there is only the student to choose. */
@Component({
  selector: 'app-new-conversation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    MatButton,
    MatFormField,
    MatInput,
    AttachmentPicker,
    StudentChooser,
    StudentNamePipe,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'conversations.start.title' | transloco"
      [subtitle]="'conversations.start.subtitle' | transloco"
      [above]="[{ labelKey: 'nav.branchInbox', link: '/conversations/inbox' }]"
    />
    <app-student-chooser [choice]="choice" />
    @if (choice.error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
    }
    @if (student(); as s) {
      <form class="card" [formGroup]="form" (ngSubmit)="send(s)" novalidate>
        @if (studentId()) {
          <p class="student">
            <span class="muted">{{ 'conversations.activityRequest.student' | transloco }}</span>
            <strong
              ><bdi>{{ s | studentName }}</bdi></strong
            >
          </p>
        }
        <app-form-field
          [label]="'conversations.start.conversationTitle' | transloco"
          for="conversation-title"
          [required]="true"
          [control]="form.controls.title"
        >
          <mat-form-field>
            <input
              matInput
              id="conversation-title"
              dir="auto"
              autocomplete="off"
              formControlName="title"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'conversations.start.message' | transloco"
          for="conversation-message"
          [required]="!form.controls.files.value.length"
          [control]="form.controls.message"
        >
          <mat-form-field>
            <textarea
              matInput
              id="conversation-message"
              rows="6"
              dir="auto"
              formControlName="message"
            ></textarea>
          </mat-form-field>
        </app-form-field>
        <app-attachment-picker [control]="form.controls.files" [disabled]="busy()" />
        <div class="form-actions">
          <button matButton="outlined" type="button" [appWaits]="busy()" (click)="choice.leave()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" [appWaits]="busy()">
            {{ 'conversations.start.send' | transloco }}
          </button>
        </div>
      </form>
    } @else if (choice.loading()) {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    :host > .alert {
      margin-block-end: 16px;
    }
    form {
      display: grid;
      gap: 16px;
    }
    .student {
      display: grid;
      gap: 4px;
      margin: 0;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class NewConversation implements HasUnsavedChanges {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Query parameter (component input binding): the student the page was opened for. Without it, one is searched. */
  readonly studentId = input<string>();

  /** Null until the API says that the guardians of this student can be written to. What was written stays for another one. */
  protected readonly student = signal<ConversationStudent | null>(null);
  protected readonly choice = new StudentChoice<ConversationStudent>(
    this.studentId,
    (id) => this.api.studentToWriteAbout(id),
    (student) => this.student.set(student),
    startErrorKey,
  );
  protected readonly busy = signal(false);

  private readonly message = messageControls();
  protected readonly form = new FormGroup({
    title: textControl(TITLE_MAX_LENGTH),
    message: this.message.text,
    files: this.message.files,
  });

  hasUnsavedChanges(): boolean {
    // Picking a file does not make the form dirty.
    return this.form.dirty || this.form.controls.files.value.length > 0;
  }

  protected send(student: ConversationStudent): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { title, message, files } = this.form.getRawValue();
    this.busy.set(true);
    this.choice.error.set(null);
    this.api
      .start({ studentId: student.id, title: title.trim(), message: message.trim() }, files)
      .subscribe({
        next: ({ id }) => {
          this.notifications.success('conversations.start.sent');
          // They may have gone to another page while it was being sent.
          if (this.destroyRef.destroyed) return;
          this.form.reset();
          // Back leads to where they came from, and not to an empty form.
          void this.router.navigate(['/conversations', id], { replaceUrl: true });
        },
        error: (e: ApiError) => {
          this.busy.set(false);
          this.choice.error.set(applyFormErrors(this.form, e, startErrorKey));
        },
      });
  }
}
