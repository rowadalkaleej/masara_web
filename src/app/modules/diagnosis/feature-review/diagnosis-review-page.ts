import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { ApiError, EffectiveSettingsService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  PageHeader,
  clearApiErrors,
  listText,
  localName,
  todayIn,
  StudentAbovePipe,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DEGREES, OUTCOMES } from '../data-access/models';
import { DiagnosisReview } from '../data-access/review-models';
import { DX_STYLES, DxNamePipe, DxStudentLinePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { focusFirstInvalid } from '../ui/item-forms';
import { CHOICE_STYLES } from '../ui/section-ui';
import { approvalInput, isAboutForm, refuseReview, reviewForm, showReview } from './review-form';
import { ReviewSectionCard } from './review-section-card';

const E = 'diagnosis.educational_diagnoses';
/** The items or the weak points changed since the review was read, so it has to be read again. */
const ITEMS_CHANGED = [
  `${E}.decisions_incomplete`,
  `${E}.decision_not_allowed`,
  `${E}.priority_required`,
];

/**
 * The one review in which a Supervisor confirms or changes every proposed decision, records the result and approves a
 * Submitted educational diagnosis. Nothing is stored before that, so what was chosen is never dropped by an answer of
 * the API, and leaving asks first.
 */
@Component({
  selector: 'app-diagnosis-review-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    StudentAbovePipe,
    DxNamePipe,
    DxStudentLinePipe,
    DefinitionPicker,
    FormField,
    LoadFailed,
    ReviewSectionCard,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header
      [title]="'diagnosis.approval.title' | transloco"
      [subtitle]="review()?.student | dxStudentLine"
      [above]="
        review()
          ? (review()!.student.id
            | studentAbove
              : (review()!.student | dxName)
              : [
                  {
                    labelKey: 'diagnosis.studentPage.title',
                    link: ['/diagnosis/students', review()!.student.id],
                  },
                  {
                    labelKey: 'diagnosis.educational.title',
                    link: ['/diagnosis/educational-diagnoses', id()],
                  },
                ])
          : []
      "
    />
    @if (review(); as r) {
      <p class="alert alert-info note">{{ 'diagnosis.approval.nothingSaved' | transloco }}</p>
      <section class="card">
        <dl class="fields">
          <dt>{{ 'diagnosis.student.title' | transloco }}</dt>
          <dd>
            <!-- A new tab: what was chosen here stays. -->
            <a [routerLink]="['/diagnosis/students', r.student.id]" target="_blank"
              >{{ r.student | dxName }} {{ 'diagnosis.approval.newTab' | transloco }}</a
            >
          </dd>
          <dt>{{ 'diagnosis.weakPointLine.title' | transloco }}</dt>
          <dd>
            <bdi dir="ltr">{{ r.weakPointLine }}</bdi>
          </dd>
        </dl>
      </section>
      <form [formGroup]="form" (ngSubmit)="approve()" novalidate>
        @for (s of r.sections; track s.sectionId) {
          <app-review-section-card
            class="block"
            [section]="s"
            [decisions]="form.controls.decisions"
          />
        }
        <section class="card block">
          <h2 class="card-title">{{ 'diagnosis.approval.result' | transloco }}</h2>
          <div class="form-grid">
            <div>
              <app-form-field
                [label]="'diagnosis.approval.category' | transloco"
                for="approval-category"
                [required]="true"
                [control]="form.controls.categoryId"
              >
                <app-definition-picker
                  type="catalog.medical_category"
                  inputId="approval-category"
                  [label]="'diagnosis.approval.category' | transloco"
                  formControlName="categoryId"
                />
              </app-form-field>
              <p class="hint medical-categories">
                @if (medicalCategories(); as names) {
                  {{ 'diagnosis.approval.medicalCategories' | transloco }}:
                  <strong>{{ names }}</strong>.
                } @else {
                  {{ 'diagnosis.approval.noMedicalCategories' | transloco }}
                }
                {{ 'diagnosis.approval.categoryHint' | transloco }}
              </p>
            </div>
            <app-form-field
              [label]="'diagnosis.approval.degree' | transloco"
              for="approval-degree"
              [hint]="'diagnosis.approval.optional' | transloco"
              [control]="form.controls.degree"
            >
              <mat-form-field>
                <mat-select
                  id="approval-degree"
                  aria-labelledby="approval-degree-label"
                  formControlName="degree"
                >
                  <mat-option [value]="null">—</mat-option>
                  @for (d of degrees; track d) {
                    <mat-option [value]="d">{{
                      'diagnosis.approval.degrees.' + d | transloco
                    }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </app-form-field>
            <app-form-field
              class="wide"
              [label]="'diagnosis.approval.recommendations' | transloco"
              for="approval-recommendations"
              [hint]="'diagnosis.approval.optional' | transloco"
              [control]="form.controls.recommendations"
            >
              <mat-form-field>
                <textarea
                  matInput
                  id="approval-recommendations"
                  rows="4"
                  dir="auto"
                  formControlName="recommendations"
                ></textarea>
              </mat-form-field>
            </app-form-field>
            <app-form-field
              class="wide"
              [label]="'diagnosis.approval.outcome' | transloco"
              for="approval-outcome"
              [required]="true"
              [control]="form.controls.outcome"
            >
              <div
                class="choices outcomes"
                id="approval-outcome"
                role="radiogroup"
                aria-required="true"
                aria-labelledby="approval-outcome-label"
              >
                @for (o of outcomes; track o) {
                  <label>
                    <input type="radio" name="outcome" formControlName="outcome" [value]="o" />
                    <span>{{ 'diagnosis.approval.outcomes.' + o | transloco }}</span>
                  </label>
                }
              </div>
            </app-form-field>
            @if (form.controls.outcome.value === 'UnderObservation') {
              <app-form-field
                [label]="'diagnosis.approval.reviewDate' | transloco"
                for="approval-review-date"
                [hint]="'diagnosis.approval.optional' | transloco"
                [control]="form.controls.reviewDate"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="approval-review-date"
                    type="date"
                    [attr.min]="today()"
                    formControlName="reviewDate"
                  />
                </mat-form-field>
              </app-form-field>
            }
          </div>
        </section>
        <!-- The page is long: the messages stay in sight with the button. -->
        <div class="bar">
          @for (e of errors(); track e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <div class="actions">
            <a matButton [routerLink]="['/diagnosis/educational-diagnoses', id()]">{{
              (closed() ? 'diagnosis.referrals.openDiagnosis' : 'common.cancel') | transloco
            }}</a>
            @if (!closed()) {
              <button matButton="filled" type="submit" [disabled]="busy() || loading()">
                {{ 'diagnosis.approval.approve' | transloco }}
              </button>
            }
          </div>
        </div>
      </form>
    } @else if (loading()) {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    } @else {
      @for (e of errors(); track e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        <a [routerLink]="['/diagnosis/educational-diagnoses', id()]">{{
          'diagnosis.referrals.openDiagnosis' | transloco
        }}</a>
      } @empty {
        <app-load-failed (retry)="again.next(null)" />
      }
    }
  `,
  styles: [
    DX_STYLES,
    CHOICE_STYLES,
    `
      .note {
        margin-block-start: 0;
      }
      .block {
        display: block;
        margin-block-start: 16px;
      }
      .wide {
        grid-column: 1 / -1;
      }
      .hint {
        margin: 8px 0 0;
        font-size: 12px;
        color: var(--color-text-muted);
      }
      .choices {
        margin-block-start: 0;
      }
      .outcomes span {
        padding-inline: 12px;
      }
      .bar {
        position: sticky;
        inset-block-end: 0;
        z-index: 2;
        margin-block-start: 16px;
        padding: 12px 16px;
        background: var(--color-surface);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
      }
    `,
  ],
})
export class DiagnosisReviewPage implements HasUnsavedChanges {
  private readonly api = inject(DiagnosisApi);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyed = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly settings = inject(EffectiveSettingsService);

  /** Of the educational diagnosis. */
  readonly id = input.required<string>();
  protected readonly degrees = DEGREES;
  protected readonly outcomes = OUTCOMES;
  protected readonly review = signal<DiagnosisReview | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly errors = signal<string[]>([]);
  /** The diagnosis can no longer be approved here. What was chosen stays to read, until the user leaves. */
  protected readonly closed = signal(false);
  /** Reads the review again. The value is the message to keep on the page: why it was out of date. */
  protected readonly again = new Subject<string | null>();

  protected readonly today = () => todayIn(this.settings.timeZone());
  protected readonly form = reviewForm(this.today);
  protected readonly medicalCategories = computed(() => {
    const lang = this.language.code();
    const names = this.review()?.medicalCategories.map((c) => localName(lang, c.nameAr, c.nameEn));
    return names?.length ? listText(names, lang) : null;
  });

  constructor() {
    merge(toObservable(this.id).pipe(map(() => null)), this.again)
      .pipe(
        switchMap((message) => {
          const id = this.id();
          if (this.review()?.id !== id) {
            this.review.set(null);
            this.closed.set(false);
            this.form.reset();
          }
          this.errors.set(message ? [message] : []);
          this.loading.set(true);
          return this.api.review(id).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              const key = diagnosisErrorKey(e);
              // Only the connection failed: the reason for reading again stays, and approving tries again.
              if (this.review() && !e.code.startsWith('diagnosis.')) return EMPTY;
              this.errors.set(key ? [key] : []);
              this.closed.set(!!this.review());
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((review) => {
        this.loading.set(false);
        showReview(this.form, review);
        this.review.set(review);
      });
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected async approve(): Promise<void> {
    const review = this.review();
    if (!review || this.busy() || this.loading() || this.closed()) return;
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.errors.set([]);
    if (this.form.invalid) {
      this.showInvalid(['validation.failed']);
      return;
    }
    this.busy.set(true);
    const sure = await this.confirm.ask({
      titleKey: 'diagnosis.approval.confirmTitle',
      messageKey: 'diagnosis.approval.confirmMessage',
      acceptKey: 'diagnosis.approval.approve',
    });
    if (!sure) {
      this.busy.set(false);
      return;
    }
    const sent = approvalInput(this.form, review);
    this.api.approve(review, sent).subscribe({
      next: () => {
        this.notifications.success('diagnosis.approval.done');
        // The user left while it was sent: they stay where they went.
        if (this.destroyed.destroyed) return;
        this.form.markAsPristine();
        void this.router.navigate(['/diagnosis/educational-diagnoses', review.id], {
          replaceUrl: true,
        });
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        const key = diagnosisErrorKey(e);
        if (isAboutForm(e)) {
          this.showInvalid(['validation.failed', ...refuseReview(this.form, e, sent)]);
        } else if (e.code === 'common.concurrency_conflict') {
          this.again.next('diagnosis.approval.conflict');
        } else if (ITEMS_CHANGED.includes(e.code)) {
          this.again.next(key);
        } else {
          this.errors.set(key ? [key] : []);
          this.closed.set(e.code.startsWith('diagnosis.'));
        }
      },
    });
  }

  /** Says what stops the approval, and leads to the first field with an error: it can be far from the button. */
  private showInvalid(errors: string[]): void {
    this.errors.set([...new Set(errors)]);
    focusFirstInvalid(this.host, this.injector);
  }
}
