import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  DateField,
  FormField,
  applyDefinitionErrors,
  WaitsDirective,
  focusAfterRemoval,
  TextLangDirective,
} from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DISABILITY_CARD_NUMBER_MAX, NOOR_CATEGORY_MAX, StudentFacts } from '../data-access/models';
import {
  DX_STYLES,
  DxNamePipe,
  diagnosisErrorKey,
  isOutOfReach,
  isOutdated,
  optionalText,
  textOrNull,
} from '../ui/diagnosis-ui';

/**
 * The student-level facts: the Noor special education category and the disability card. Kept once per student, and
 * changed in place by whoever may.
 */
@Component({
  selector: 'app-student-facts-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    DateField,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.facts.title' | transloco }}</h2>
        @if (canEdit() && !editing()) {
          <button matButton="outlined" type="button" data-after-removal="add" (click)="edit()">
            <mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}
          </button>
        }
      </div>
      @if (editing()) {
        <form data-removes [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'diagnosis.facts.noorCategory' | transloco"
              for="facts-noor-category"
              [control]="form.controls.noorCategory"
            >
              <mat-form-field>
                <input
                  matInput
                  id="facts-noor-category"
                  dir="auto"
                  formControlName="noorCategory"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'diagnosis.facts.disabilityCardNumber' | transloco"
              for="facts-card-number"
              [control]="form.controls.disabilityCardNumber"
            >
              <mat-form-field>
                <input
                  matInput
                  id="facts-card-number"
                  dir="ltr"
                  formControlName="disabilityCardNumber"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'diagnosis.facts.disabilityCardExpiry' | transloco"
              for="facts-card-expiry"
              [control]="form.controls.disabilityCardExpiry"
            >
              <app-date-field inputId="facts-card-expiry" formControlName="disabilityCardExpiry" />
            </app-form-field>
          </div>
          <div class="form-actions">
            <button matButton type="button" [appWaits]="busy()" (click)="editing.set(null)">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [appWaits]="busy()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      } @else {
        <dl class="fields">
          <dt>{{ 'diagnosis.facts.noorCategory' | transloco }}</dt>
          <dd [attr.dir]="facts().noorCategory ? 'auto' : null">
            {{ facts().noorCategory || '—' }}
          </dd>
          <dt>{{ 'diagnosis.facts.disabilityCardNumber' | transloco }}</dt>
          <dd>
            <bdi dir="ltr">{{ facts().disabilityCardNumber || '—' }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.facts.disabilityCardExpiry' | transloco }}</dt>
          <dd>
            <bdi>{{ facts().disabilityCardExpiry | appDate }}</bdi>
          </dd>
        </dl>
        @if (facts().updatedAt; as at) {
          <p class="muted updated">
            {{ 'diagnosis.facts.updatedBy' | transloco }}
            <bdi>{{ facts().updatedBy | dxName }}</bdi> ·
            <bdi>{{ at | appDate: 'datetime' }}</bdi>
          </p>
        }
      }
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      .title {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-block-end: 12px;
      }
      .title .card-title {
        margin: 0;
      }
      .updated {
        margin: 12px 0 0;
      }
    `,
  ],
})
export class StudentFactsCard {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);

  readonly studentId = input.required<string>();
  readonly facts = input.required<StudentFacts>();
  readonly canEdit = input.required<boolean>();
  readonly saved = output<StudentFacts>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  /** The facts the form was opened with. Their version is sent, so that a change made since is not overwritten. */
  protected readonly editing = signal<StudentFacts | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    noorCategory: optionalText(NOOR_CATEGORY_MAX),
    disabilityCardNumber: optionalText(DISABILITY_CARD_NUMBER_MAX),
    disabilityCardExpiry: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    focusAfterRemoval(this.editing);
  }

  protected edit(): void {
    const facts = this.facts();
    this.form.reset({
      noorCategory: facts.noorCategory ?? '',
      disabilityCardNumber: facts.disabilityCardNumber ?? '',
      disabilityCardExpiry: facts.disabilityCardExpiry ?? '',
    });
    this.error.set(null);
    this.editing.set(facts);
  }

  protected save(): void {
    const editing = this.editing();
    this.form.markAllAsTouched();
    if (this.form.invalid || !editing || this.busy()) return;
    const value = this.form.getRawValue();
    const facts = {
      noorCategory: textOrNull(value.noorCategory),
      disabilityCardNumber: textOrNull(value.disabilityCardNumber),
      disabilityCardExpiry: textOrNull(value.disabilityCardExpiry),
    };
    this.busy.set(true);
    this.error.set(null);
    this.api.saveFacts(this.studentId(), facts, editing.version).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.editing.set(null);
        this.notifications.success('diagnosis.saved');
        this.saved.emit(saved);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutdated(e) || isOutOfReach(e)) {
          this.editing.set(null);
          this.outdated.emit(e);
          return;
        }
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : diagnosisErrorKey(e),
        );
      },
    });
  }
}
