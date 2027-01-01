import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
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
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import {
  DateField,
  FormField,
  HasUnsavedChanges,
  PageHeader,
  Tag,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import {
  ActivityOffer,
  INSTRUCTION_MAX_LENGTH,
  MAX_ACTIVITIES,
  OfferedActivity,
  TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from '../data-access/models';
import { StudentChoice, StudentChooser } from '../feature-student-choice/student-choice';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { SentTextPipe } from '../ui/sent-text';
import { textControl } from '../ui/text-control';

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
    DateField,
    FormField,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatInput,
    SentTextPipe,
    StudentChooser,
    StudentNamePipe,
    Tag,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'conversations.activityRequest.title' | transloco"
      [subtitle]="'conversations.activityRequest.subtitle' | transloco"
      [above]="[{ labelKey: 'nav.branchInbox', link: '/conversations/inbox' }]"
    />
    <app-student-chooser [choice]="choice" />
    @if (choice.error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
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
                  <span dir="auto"
                    ><bdi>{{ a.objective | sentText }}</bdi></span
                  >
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
                    <app-date-field
                      formControlName="dueOn"
                      [inputId]="'due-on-' + i"
                      [min]="o.today"
                    />
                  </app-form-field>
                } @else {
                  <p class="offered muted" dir="auto">
                    <bdi>{{ a.instruction | sentText }}</bdi>
                  </p>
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
          <button matButton="outlined" type="button" [appWaits]="busy()" (click)="choice.leave()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" [appWaits]="busy()">
            {{ 'conversations.activityRequest.send' | transloco }}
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

  protected readonly languages = LANGUAGES;
  protected readonly max = MAX_ACTIVITIES;

  protected readonly offer = signal<ActivityOffer | null>(null);
  protected readonly choice = new StudentChoice<ActivityOffer>(
    this.studentId,
    (id) => this.api.activityOffer(id),
    (offer) => this.show(offer),
    silentErrorKey,
  );
  protected readonly busy = signal(false);
  /** The form was sent once: from then on it says what is missing. */
  protected readonly sent = signal(false);
  protected readonly choiceError = signal<string | null>(null);

  protected readonly form = new FormGroup({
    title: textControl(TITLE_MAX_LENGTH),
    message: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(TEXT_MAX_LENGTH),
    }),
    activities: new FormArray<ActivityGroup>([]),
  });

  constructor() {
    this.form.controls.activities.valueChanges.subscribe(() => {
      if (this.sent()) this.choiceError.set(this.choiceProblem());
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /** The activities of the student. Those that were there before keep what was typed in. For another student they all go; the title
   * and the message stay. */
  private show(offer: ActivityOffer | null): void {
    const { activities } = this.form.controls;
    if (!offer) {
      this.offer.set(null);
      activities.clear({ emitEvent: false });
      this.choiceError.set(null);
      return;
    }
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
    this.choice.error.set(null);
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
            // Back leads to where they came from, and not to an empty form.
            void this.router.navigate(['/conversations', conversation.id], { replaceUrl: true });
          }
        },
        error: (e: ApiError) => {
          if (this.destroyRef.destroyed) return;
          this.busy.set(false);
          this.choice.error.set(
            applyFormErrors(
              this.form,
              onTheirFields(
                e,
                chosen.map(({ index }) => index),
              ),
              silentErrorKey,
            ),
          );
          // The IEP changed while the form was open.
          if (e.code === 'conversations.activity_requests.not_offered') this.choice.readAgain();
        },
      });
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
