import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { ApiError, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import { EmptyState, ErrorKey, FormField, HasUnsavedChanges, PageHeader, Tag } from '@shared';
import { Subscription } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import {
  ActivityOffer,
  INSTRUCTION_MAX_LENGTH,
  MAX_ACTIVITIES,
  OfferedActivity,
  TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from '../data-access/models';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { SentTextPipe } from '../ui/sent-text';
import { textControl } from '../ui/text-control';
import { StudentSearch } from './student-search';

const LANGUAGES = ['ar', 'en'] as const;

/** One activity of the offer. What belongs to it counts only while it is ticked. */
function activityGroup(offered: OfferedActivity, today: string) {
  const instruction = (text: string | null) =>
    new FormControl(text ?? '', {
      nonNullable: true,
      validators: Validators.maxLength(INSTRUCTION_MAX_LENGTH),
    });
  return new FormGroup(
    {
      isChosen: new FormControl(false, { nonNullable: true }),
      ar: instruction(offered.instruction.ar),
      en: instruction(offered.instruction.en),
      dueOn: new FormControl('', {
        nonNullable: true,
        validators: ({ value }: AbstractControl<string>): ValidationErrors | null =>
          value && value < today
            ? { api: { code: 'conversations.activityRequest.datePassed' } }
            : null,
      }),
    },
    ({ value }) => (value.ar.trim() || value.en.trim() ? null : { required: true }),
  );
}
type ActivityGroup = ReturnType<typeof activityGroup>;

/** A Supervisor asks the guardians of a student to do activities at home. They come from the student's IEP: the Supervisor
 * ticks them, and changes what to do if they like. */
@Component({
  selector: 'app-new-activity-request',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    FormField,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatInput,
    SentTextPipe,
    StudentNamePipe,
    StudentSearch,
    Tag,
  ],
  template: `
    <app-page-header
      [title]="'conversations.activityRequest.title' | transloco"
      [subtitle]="'conversations.activityRequest.subtitle' | transloco"
    />
    @if (!studentId()) {
      @if (branch; as b) {
        <div class="card">
          <app-student-search [branchId]="b.id" (chosen)="chosenId.set($event?.id)" />
        </div>
      } @else {
        <app-empty-state [title]="'conversations.inbox.noBranch' | transloco" />
      }
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
    }
    @if (offer(); as o) {
      <form class="card" [formGroup]="form" (ngSubmit)="send(o)" novalidate>
        @if (studentId()) {
          <p class="student">
            <span class="muted">{{ 'conversations.activityRequest.student' | transloco }}</span>
            <strong
              ><bdi>{{ o.student | studentName }}</bdi></strong
            >
          </p>
        }
        <app-form-field
          [label]="'conversations.activityRequest.requestTitle' | transloco"
          for="request-title"
          [required]="true"
          [control]="form.controls.title"
        >
          <mat-form-field>
            <input
              matInput
              id="request-title"
              dir="auto"
              autocomplete="off"
              formControlName="title"
            />
          </mat-form-field>
        </app-form-field>
        <fieldset>
          <legend>
            {{ 'conversations.activityRequest.activities' | transloco }}
            <span class="required" aria-hidden="true">*</span>
          </legend>
          <p class="muted">
            {{ 'conversations.activityRequest.activitiesHint' | transloco: { max } }}
          </p>
          @if (choiceError(); as e) {
            <div class="problem" role="alert">{{ e | transloco: { max } }}</div>
          }
          <ul>
            @for (a of o.activities; track a.sourceId; let i = $index) {
              @let group = form.controls.activities.controls[i];
              <li [formGroup]="group">
                <mat-checkbox formControlName="isChosen">
                  <span dir="auto">{{ a.objective | sentText }}</span>
                  @if (a.isSuggested) {
                    <app-tag>{{ 'conversations.activityRequest.suggested' | transloco }}</app-tag>
                  }
                </mat-checkbox>
                @if (group.controls.isChosen.value) {
                  <div class="form-grid">
                    @for (lang of languages; track lang) {
                      <app-form-field
                        [label]="'conversations.activityRequest.' + lang | transloco"
                        [for]="'instruction-' + lang + '-' + i"
                        [control]="group.controls[lang]"
                      >
                        <mat-form-field>
                          <textarea
                            matInput
                            rows="3"
                            [id]="'instruction-' + lang + '-' + i"
                            [attr.lang]="lang"
                            [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                            [formControlName]="lang"
                          ></textarea>
                        </mat-form-field>
                      </app-form-field>
                    }
                  </div>
                  @if (sent() && group.hasError('required')) {
                    <div class="problem" role="alert">
                      {{ 'conversations.activityRequest.oneLanguage' | transloco }}
                    </div>
                  }
                  <app-form-field
                    class="date"
                    [label]="'conversations.activityRequest.dueOn' | transloco"
                    [for]="'due-on-' + i"
                    [control]="group.controls.dueOn"
                  >
                    <mat-form-field>
                      <input
                        matInput
                        type="date"
                        formControlName="dueOn"
                        [id]="'due-on-' + i"
                        [attr.min]="o.today"
                      />
                    </mat-form-field>
                  </app-form-field>
                } @else {
                  <p class="offered muted" dir="auto">{{ a.instruction | sentText }}</p>
                }
              </li>
            }
          </ul>
        </fieldset>
        <app-form-field
          [label]="'conversations.activityRequest.message' | transloco"
          for="request-message"
          [control]="form.controls.message"
        >
          <mat-form-field>
            <textarea
              matInput
              id="request-message"
              rows="4"
              dir="auto"
              formControlName="message"
            ></textarea>
          </mat-form-field>
        </app-form-field>
        <div class="form-actions">
          <button matButton="outlined" type="button" (click)="cancel()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" [disabled]="busy()">
            {{ 'conversations.activityRequest.send' | transloco }}
          </button>
        </div>
      </form>
    } @else if (loading()) {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host > .card,
    :host > .alert {
      margin-block-end: 16px;
    }
    form {
      display: grid;
      gap: 16px;
    }
    p {
      margin: 0;
    }
    .student {
      display: grid;
      gap: 4px;
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
      min-inline-size: 0;
    }
    legend {
      padding: 0;
      font-size: 14px;
      font-weight: 700;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: grid;
      gap: 8px;
      padding-block: 12px;
      overflow-wrap: anywhere;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .offered {
      padding-inline-start: 40px;
      font-size: 13px;
    }
    mat-checkbox app-tag {
      margin-inline-start: 8px;
    }
    .date {
      max-inline-size: 16rem;
    }
    .required,
    .problem {
      color: var(--color-danger);
    }
    .problem {
      margin-block-start: 4px;
      font-size: 12px;
      font-weight: 500;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class NewActivityRequest implements HasUnsavedChanges {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Query parameter (component input binding): the student the page was opened for. Without it, one is searched. */
  readonly studentId = input<string>();

  protected readonly branch = inject(BranchContextService).activeBranch();
  protected readonly chosenId = linkedSignal(() => this.studentId());
  protected readonly languages = LANGUAGES;
  protected readonly max = MAX_ACTIVITIES;

  protected readonly offer = signal<ActivityOffer | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  /** The form was sent once: from then on it says what is missing. */
  protected readonly sent = signal(false);
  protected readonly choiceError = signal<string | null>(null);
  private request: Subscription | null = null;

  protected readonly form = new FormGroup({
    title: textControl(TITLE_MAX_LENGTH),
    message: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(TEXT_MAX_LENGTH),
    }),
    activities: new FormArray<ActivityGroup>([]),
  });

  constructor() {
    effect(() => {
      const id = this.chosenId();
      untracked(() => this.read(id));
    });
    this.form.controls.activities.valueChanges.subscribe(() => {
      if (this.sent()) this.choiceError.set(this.choiceProblem());
    });
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /** The activities of this student. What was chosen for another one goes; the title and the message stay. */
  private read(studentId: string | undefined): void {
    this.request?.unsubscribe();
    this.error.set(null);
    this.choiceError.set(null);
    this.offer.set(null);
    this.form.controls.activities.clear();
    this.loading.set(!!studentId);
    if (!studentId) return;
    this.request = this.api.activityOffer(studentId).subscribe({
      next: (offer) => {
        this.loading.set(false);
        this.show(offer);
      },
      error: (e: ApiError) => {
        this.loading.set(false);
        this.error.set(silentErrorKey(e));
      },
    });
  }

  /** Those that were there before keep what was typed in. */
  private show(offer: ActivityOffer): void {
    const { activities } = this.form.controls;
    const before = new Map(
      (this.offer()?.activities ?? []).map((a, i) => [a.sourceId, activities.at(i)]),
    );
    activities.clear({ emitEvent: false });
    for (const a of offer.activities) {
      activities.push(before.get(a.sourceId) ?? activityGroup(a, offer.today), {
        emitEvent: false,
      });
    }
    this.offer.set(offer);
  }

  private choiceProblem(): string | null {
    const count = this.form.controls.activities.controls.filter(
      (g) => g.controls.isChosen.value,
    ).length;
    return count === 0
      ? 'conversations.activityRequest.chooseOne'
      : count > MAX_ACTIVITIES
        ? 'conversations.activityRequest.tooMany'
        : null;
  }

  protected send(offer: ActivityOffer): void {
    const { title, message, activities } = this.form.controls;
    this.sent.set(true);
    this.form.markAllAsTouched();
    this.choiceError.set(this.choiceProblem());
    const chosen = activities.controls
      .map((group, index) => ({ group, index }))
      .filter(({ group }) => group.controls.isChosen.value);
    const isInvalid = title.invalid || message.invalid || chosen.some(({ group }) => group.invalid);
    if (isInvalid || this.choiceError() || this.busy()) return;

    this.busy.set(true);
    this.error.set(null);
    this.api
      .requestActivities({
        studentId: offer.student.id,
        title: title.value.trim(),
        message: message.value.trim(),
        activities: chosen.map(({ group, index }) => {
          const { ar, en, dueOn } = group.getRawValue();
          return {
            sourceId: offer.activities[index].sourceId,
            instruction: { ar: ar.trim() || null, en: en.trim() || null },
            dueOn: dueOn || null,
          };
        }),
      })
      .subscribe({
        next: (conversation) => {
          this.notifications.success('conversations.activityRequest.sent');
          this.form.markAsPristine();
          // They may have gone to another page while it was being sent.
          if (!this.destroyRef.destroyed) {
            void this.router.navigate(['/conversations', conversation.id]);
          }
        },
        error: (e: ApiError) => {
          if (this.destroyRef.destroyed) return;
          this.busy.set(false);
          this.error.set(
            applyFormErrors(
              this.form,
              onTheirFields(
                e,
                chosen.map(({ index }) => index),
              ),
              silentErrorKey,
            ),
          );
          if (e.code === 'conversations.activity_requests.not_offered') this.readAgain(offer);
        },
      });
  }

  /** The IEP changed while the form was open. */
  private readAgain({ student }: ActivityOffer): void {
    this.request?.unsubscribe();
    this.request = this.api.activityOffer(student.id).subscribe({
      next: (offer) => this.show(offer),
      error: (e: ApiError) => {
        this.offer.set(null);
        this.error.set(silentErrorKey(e));
      },
    });
  }

  protected cancel(): void {
    void this.router.navigate(['/conversations/inbox']);
  }
}

/** The API counts the activities that were sent (`activities[1].dueOn`), and the form those that are offered. */
function onTheirFields(error: ApiError, sent: readonly number[]): ApiError {
  const errors = error.errors?.map((e) => {
    const [, index, field] = /^activities\[(\d+)\]\.(?:instruction\.)?(\w+)$/.exec(e.field) ?? [];
    if (!field) return e;
    const own = e.code === 'conversations.activity_requests.date_passed';
    return {
      ...e,
      field: `activities.${sent[+index]}.${field}`,
      ...(own && { code: 'conversations.activityRequest.datePassed' }),
    };
  });
  return { ...error, errors } as ApiError;
}
