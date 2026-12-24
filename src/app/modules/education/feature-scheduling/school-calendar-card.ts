import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, apiErrorKey } from '@shared';
import { Observable } from 'rxjs';
import { Loaded } from '../data-access/loaded';
import { CalendarSettings, WEEK_DAYS, WeekDay } from '../data-access/models';
import { SchedulingApi } from '../data-access/scheduling.api';
import { messageError, schedulingErrorKey } from '../ui/scheduling-forms';
import { SettingsCard } from '../ui/settings-card';

const MAX_MINUTES = 24 * 60;

/** The number typed, in Western or Arabic digits; null when empty, NaN when it is not a whole number. */
function toWhole(typed: string): number | null {
  const text = typed.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (!text) return null;
  return /^\d{1,4}$/.test(text) ? Number(text) : NaN;
}

function wholeNumber(control: AbstractControl<string>): ValidationErrors | null {
  return Number.isNaN(toWhole(control.value))
    ? messageError('education.scheduling.length.whole')
    : null;
}

/**
 * The school days and the school day length of a branch. They are saved apart but share one version, so only one save runs
 * at a time, and what is typed in the other one stays.
 */
@Component({
  selector: 'app-school-calendar-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    SettingsCard,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatInput,
  ],
  template: `
    <app-settings-card
      [title]="'education.scheduling.schoolDays.title' | transloco"
      [failed]="settings.failed()"
      [failedText]="'education.scheduling.calendarFailed' | transloco"
      (retry)="settings.reload()"
    >
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (settings.value(); as s) {
        <form class="days-form" (submit)="$event.preventDefault(); saveDays()" novalidate>
          <fieldset aria-describedby="school-days-hint">
            <legend class="sr-only">
              {{ 'education.scheduling.schoolDays.title' | transloco }}
            </legend>
            <p id="school-days-hint" class="muted">
              {{ 'education.scheduling.schoolDays.hint' | transloco }}
            </p>
            <div class="days">
              @for (day of weekDays; track day) {
                <mat-checkbox
                  [checked]="days().has(day)"
                  [disabled]="saving()"
                  (change)="toggle(day, $event.checked)"
                  >{{ 'education.scheduling.schoolDays.days.' + day | transloco }}</mat-checkbox
                >
              }
            </div>
          </fieldset>
          @if (daysError(); as e) {
            <div class="error" role="alert">{{ e | transloco }}</div>
          }
          <div class="form-actions">
            <button matButton="filled" type="submit" [disabled]="saving()">
              {{ 'education.scheduling.schoolDays.save' | transloco }}
            </button>
          </div>
        </form>

        <form class="length-form" [formGroup]="length" (ngSubmit)="saveLength()" novalidate>
          <h3 id="school-day-length">{{ 'education.scheduling.length.title' | transloco }}</h3>
          @if (s.schoolDayMinutes === null) {
            <p class="muted not-set">{{ 'education.scheduling.length.notSet' | transloco }}</p>
          }
          <div class="fields" role="group" aria-labelledby="school-day-length">
            <app-form-field
              [label]="'education.scheduling.length.hours' | transloco"
              for="length-hours"
              [control]="length.controls.hours"
            >
              <mat-form-field>
                <!-- Not number fields: those give nothing for what is not a number, which would be saved as zero. -->
                <input
                  matInput
                  id="length-hours"
                  formControlName="hours"
                  inputmode="numeric"
                  autocomplete="off"
                  [readonly]="saving()"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'education.scheduling.length.minutes' | transloco"
              for="length-minutes"
              [control]="length.controls.minutes"
            >
              <mat-form-field>
                <input
                  matInput
                  id="length-minutes"
                  formControlName="minutes"
                  inputmode="numeric"
                  autocomplete="off"
                  [readonly]="saving()"
                />
              </mat-form-field>
            </app-form-field>
          </div>
          <div class="form-actions">
            <button matButton="filled" type="submit" [disabled]="saving()">
              {{ 'education.scheduling.length.save' | transloco }}
            </button>
          </div>
        </form>
      } @else {
        <p class="muted">{{ 'common.loading' | transloco }}</p>
      }
    </app-settings-card>
  `,
  styles: `
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
      min-inline-size: 0;
    }
    p {
      margin: 0 0 8px;
    }
    .days {
      display: flex;
      flex-wrap: wrap;
      gap: 0 16px;
    }
    .error {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
    .length-form {
      margin-block-start: 16px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    .fields {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
    app-form-field {
      inline-size: 14rem;
    }
    .sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class SchoolCalendarCard implements OnInit {
  private readonly api = inject(SchedulingApi);
  private readonly notifications = inject(NotificationService);

  readonly branchId = input.required<string>();

  protected readonly weekDays = WEEK_DAYS;
  protected readonly settings = new Loaded(
    () => this.api.calendarSettings(this.branchId()),
    (s) => {
      this.showDays(s);
      this.showLength(s);
      if (this.changedMeanwhile) {
        this.changedMeanwhile = false;
        this.error.set('definitions.errors.concurrency_conflict');
      }
    },
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly days = signal<ReadonlySet<WeekDay>>(new Set());
  protected readonly daysError = signal<string | null>(null);
  protected readonly length = new FormGroup({
    hours: new FormControl('', { nonNullable: true, validators: wholeNumber }),
    minutes: new FormControl('', { nonNullable: true, validators: wholeNumber }),
  });
  /** Someone else saved first, which is said once their values are shown. */
  private changedMeanwhile = false;

  ngOnInit(): void {
    this.settings.reload();
  }

  protected toggle(day: WeekDay, on: boolean): void {
    this.daysError.set(null);
    this.days.update((days) => new Set(WEEK_DAYS.filter((d) => (d === day ? on : days.has(d)))));
  }

  protected saveDays(): void {
    const days = WEEK_DAYS.filter((d) => this.days().has(d));
    if (!days.length) {
      this.daysError.set('education.scheduling.schoolDays.atLeastOne');
      return;
    }
    this.save((version) => this.api.setSchoolDays(this.branchId(), days, version), {
      saved: (s) => {
        this.showDays(s);
        this.notifications.success('education.scheduling.schoolDays.saved');
      },
      invalid: (key) => this.daysError.set(key),
    });
  }

  protected saveLength(): void {
    const { hours, minutes } = this.length.controls;
    // Clears what an earlier save refused about the two together.
    hours.updateValueAndValidity();
    minutes.updateValueAndValidity();
    this.length.markAllAsTouched();
    if (this.length.invalid) return;
    const h = toWhole(hours.value);
    const m = toWhole(minutes.value);
    if (h === null && m === null) {
      hours.setErrors({ required: true });
      return;
    }
    const total = (h ?? 0) * 60 + (m ?? 0);
    if (total < 1 || total > MAX_MINUTES) {
      minutes.setErrors(messageError('education.scheduling.length.range'));
      return;
    }
    this.save((version) => this.api.setSchoolDayLength(this.branchId(), total, version), {
      saved: (s) => {
        this.showLength(s);
        this.notifications.success('education.scheduling.length.saved');
      },
      invalid: (key) => minutes.setErrors(messageError(key)),
    });
  }

  private save(
    request: (version: number) => Observable<CalendarSettings>,
    on: { saved: (s: CalendarSettings) => void; invalid: (key: string) => void },
  ): void {
    const current = this.settings.value();
    if (!current || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    request(current.version).subscribe({
      next: (s) => {
        this.saving.set(false);
        this.settings.value.set(s);
        on.saved(s);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        if (e.code === 'common.concurrency_conflict') {
          this.changedMeanwhile = true;
          this.settings.reload();
        } else if (e.code === 'validation.failed') {
          on.invalid(apiErrorKey(e.errors?.[0]?.code ?? e.code));
        } else {
          this.error.set(schedulingErrorKey(e));
        }
      },
    });
  }

  private showDays(s: CalendarSettings): void {
    this.days.set(new Set(s.schoolDays));
    this.daysError.set(null);
  }

  private showLength({ schoolDayMinutes: total }: CalendarSettings): void {
    this.length.reset({
      hours: total === null ? '' : String(Math.floor(total / 60)),
      minutes: total === null ? '' : String(total % 60),
    });
  }
}
