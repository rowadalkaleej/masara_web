import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { ApiError, EffectiveSettingsService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  DateField,
  FormField,
  applyDefinitionErrors,
  focusAfterRemoval,
  todayIn,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MedicalDiagnosisItem, ReportExpectation } from '../data-access/models';
import { diagnosisErrorKey, isOutOfReach, isOutdated, notBefore } from '../ui/diagnosis-ui';

/**
 * What is expected of a report that is not on file: the date it should arrive, or that it is not required. A
 * Supervisor sets either one and takes it back; the others read it. Nothing waits for it. Nothing is expected for a
 * record that no longer applies: no reminder goes out for it, and it does not count for the mark on the student file.
 */
@Component({
  selector: 'app-report-expectation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DateField,
    FormField,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let r = record();
    @if (r.state === 'Current' && r.report !== 'OnFile') {
      @if (r.reportExpectedOn) {
        <p>
          {{ 'diagnosis.report.expected.on' | transloco }}
          <bdi>{{ r.reportExpectedOn | appDate }}</bdi>
        </p>
      }
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (editing()) {
        <form data-removes="date" [formGroup]="form" (ngSubmit)="saveDate()" novalidate>
          <app-form-field
            [label]="'diagnosis.report.expected.date' | transloco"
            [for]="'report-expected-' + r.id"
            [required]="true"
            [control]="form.controls.expectedOn"
          >
            <app-date-field
              data-after-removal="add"
              data-removal-list="date"
              [inputId]="'report-expected-' + r.id"
              [min]="today()"
              formControlName="expectedOn"
            />
          </app-form-field>
          <div class="form-actions">
            <button matButton type="button" [appWaits]="busy()" (click)="editing.set(false)">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [appWaits]="busy()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      } @else if (canEdit()) {
        <div class="buttons">
          @if (r.report === 'NotRequired') {
            <button
              matButton
              type="button"
              data-removes="date"
              data-after-removal="add"
              data-removal-list="not-required"
              [appWaits]="busy()"
              (click)="takeBack()"
            >
              {{ 'diagnosis.report.notRequired.undo' | transloco }}
            </button>
          } @else {
            <button
              matButton
              type="button"
              data-removes="date"
              data-after-removal="add"
              data-removal-list="date"
              [appWaits]="busy()"
              (click)="edit()"
            >
              {{
                (r.reportExpectedOn
                  ? 'diagnosis.report.expected.change'
                  : 'diagnosis.report.expected.set'
                ) | transloco
              }}
            </button>
            @if (r.reportExpectedOn) {
              <button
                matButton
                type="button"
                data-removes="date"
                [appWaits]="busy()"
                (click)="takeBack()"
              >
                {{ 'diagnosis.report.expected.remove' | transloco }}
              </button>
            }
            <button
              matButton
              type="button"
              data-removes="not-required"
              [appWaits]="busy()"
              (click)="notRequired()"
            >
              {{ 'diagnosis.report.notRequired.action' | transloco }}
            </button>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 12px 0 0;
      font-weight: 500;
    }
    form {
      max-inline-size: 20rem;
      margin-block-start: 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .alert {
      margin-block: 12px 0;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
      margin-block-start: 8px;
    }
  `,
})
export class ReportExpectationControl {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);
  private readonly settings = inject(EffectiveSettingsService);

  readonly record = input.required<MedicalDiagnosisItem>();
  readonly canEdit = input.required<boolean>();
  readonly changed = output<MedicalDiagnosisItem>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly today = computed(() => todayIn(this.settings.timeZone()));
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    expectedOn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBefore(() => this.today())],
    }),
  });

  constructor() {
    focusAfterRemoval(() => [this.record(), this.editing()]);
  }

  protected edit(): void {
    this.form.reset({ expectedOn: this.record().reportExpectedOn ?? '' });
    this.error.set(null);
    this.editing.set(true);
  }

  protected saveDate(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.save({ expectedOn: this.form.getRawValue().expectedOn, notRequired: false });
  }

  protected notRequired(): void {
    this.save({ expectedOn: null, notRequired: true });
  }

  protected takeBack(): void {
    this.save({ expectedOn: null, notRequired: false });
  }

  private save(expectation: ReportExpectation): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.expectReport(this.record(), expectation).subscribe({
      next: (item) => {
        this.busy.set(false);
        this.editing.set(false);
        this.notifications.success('diagnosis.saved');
        this.changed.emit(item);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutdated(e) || isOutOfReach(e)) {
          this.editing.set(false);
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
