import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect, MatSelectTrigger } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import {
  EmptyState,
  ErrorKey,
  FormField,
  PageHeader,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { MyChild, TITLE_MAX_LENGTH } from '../data-access/models';
import { AttachmentPicker } from '../ui/attachment-picker';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { messageControls, textControl } from '../ui/text-control';

/** A guardian opens a Question about one of their children. It goes to the Supervisors of the child's branch, so
 * there is nobody to choose. */
@Component({
  selector: 'app-ask-question',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    FormField,
    StudentNamePipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatSelectTrigger,
    MatOption,
    MatButton,
    AttachmentPicker,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'conversations.ask.title' | transloco"
      [subtitle]="'conversations.ask.subtitle' | transloco"
      [above]="[{ labelKey: 'nav.myConversations', link: '/conversations' }]"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
    }
    @if (children(); as list) {
      @if (list.length) {
        <form class="card" [formGroup]="form" (ngSubmit)="send()" novalidate>
          <app-form-field
            [label]="'conversations.ask.child' | transloco"
            for="question-child"
            [required]="true"
            [control]="form.controls.studentId"
          >
            <mat-form-field>
              <mat-select
                id="question-child"
                aria-labelledby="question-child-label"
                formControlName="studentId"
              >
                <mat-select-trigger>
                  <bdi>{{ chosen(list) | studentName }}</bdi>
                </mat-select-trigger>
                @for (c of list; track c.studentId) {
                  <mat-option [value]="c.studentId"
                    ><bdi>{{ c | studentName }}</bdi></mat-option
                  >
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'conversations.ask.questionTitle' | transloco"
            for="question-title"
            [required]="true"
            [control]="form.controls.title"
          >
            <mat-form-field>
              <input
                matInput
                id="question-title"
                formControlName="title"
                dir="auto"
                autocomplete="off"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'conversations.ask.message' | transloco"
            for="question-message"
            [required]="!form.controls.files.value.length"
            [control]="form.controls.message"
          >
            <mat-form-field>
              <textarea
                matInput
                id="question-message"
                rows="6"
                formControlName="message"
                dir="auto"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-attachment-picker [control]="form.controls.files" [disabled]="busy()" />
          <div class="form-actions">
            <a matButton="outlined" routerLink="/conversations">{{
              'common.cancel' | transloco
            }}</a>
            <button matButton="filled" type="submit" [appWaits]="busy()">
              {{ 'conversations.ask.send' | transloco }}
            </button>
          </div>
        </form>
      } @else {
        <app-empty-state [title]="'conversations.ask.noChildren' | transloco" />
      }
    } @else if (!error()) {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    form {
      display: grid;
      gap: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class AskQuestion {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly children = signal<MyChild[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);

  private readonly message = messageControls();
  protected readonly form = new FormGroup({
    studentId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    title: textControl(TITLE_MAX_LENGTH),
    message: this.message.text,
    files: this.message.files,
  });

  constructor() {
    this.api.myChildren().subscribe({
      next: (children) => {
        this.children.set(children);
        if (children.length === 1) {
          this.form.controls.studentId.setValue(children[0].studentId);
        }
      },
      error: (e: ApiError) => this.error.set(silentErrorKey(e)),
    });
  }

  protected chosen(children: MyChild[]): MyChild | undefined {
    return children.find((c) => c.studentId === this.form.controls.studentId.value);
  }

  protected send(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { studentId, title, message, files } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api.ask({ studentId, title: title.trim(), message: message.trim() }, files).subscribe({
      next: (conversation) => {
        this.notifications.success('conversations.ask.sent');
        // The guardian may have gone to another page while it was being sent.
        if (!this.destroyRef.destroyed) {
          void this.router.navigate(['/conversations', conversation.id]);
        }
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(applyFormErrors(this.form, e));
      },
    });
  }
}
