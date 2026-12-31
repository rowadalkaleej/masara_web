import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, wholeNumber, WaitsDirective } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { EducationalDiagnosis, WEAK_POINT_LINE_MAX } from '../data-access/models';
import { diagnosisErrorKey, isOutdated } from '../ui/diagnosis-ui';

/**
 * The weak-point line in force: the school's, or another one for this diagnosis only. A Supervisor changes it and goes
 * back to the school's line.
 */
@Component({
  selector: 'app-weak-point-line-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    @let d = diagnosis();
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.weakPointLine.title' | transloco }}</h2>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <p>
        <strong
          ><bdi dir="ltr" class="line">{{ d.weakPointLine }}</bdi></strong
        >
        ·
        {{ 'diagnosis.weakPointLine.' + (d.isLineOverridden ? 'changed' : 'ofSchool') | transloco }}
      </p>
      <p class="muted">{{ 'diagnosis.weakPointLine.hint' | transloco }}</p>
      @if (d.canEdit) {
        <p class="muted">{{ 'diagnosis.weakPointLine.signedHint' | transloco }}</p>
        <form (submit)="save($event)" novalidate>
          <app-form-field
            class="field"
            [label]="'diagnosis.weakPointLine.field' | transloco"
            for="weak-point-line"
            [required]="true"
            [control]="line"
          >
            <mat-form-field>
              <input
                matInput
                id="weak-point-line"
                type="number"
                dir="ltr"
                min="0"
                [max]="max"
                aria-required="true"
                [formControl]="line"
              />
            </mat-form-field>
          </app-form-field>
          <div class="form-actions">
            @if (d.isLineOverridden) {
              <button matButton type="button" [appWaits]="busy()" (click)="change(null)">
                {{ 'diagnosis.weakPointLine.useSchool' | transloco }}
              </button>
            }
            <button matButton="outlined" type="submit" [appWaits]="busy()">
              {{ 'diagnosis.weakPointLine.save' | transloco }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    .line {
      font-size: 17px;
      font-variant-numeric: tabular-nums;
    }
    .field {
      display: block;
      max-inline-size: 16rem;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class WeakPointLineCard implements HasUnsavedChanges {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);

  readonly diagnosis = input.required<EducationalDiagnosis>();
  readonly changed = output<EducationalDiagnosis>();
  /** Someone else acted first: the page has to load the diagnosis again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly max = WEAK_POINT_LINE_MAX;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly line = new FormControl<number | null>(null, [
    Validators.required,
    wholeNumber,
    Validators.min(0),
    Validators.max(WEAK_POINT_LINE_MAX),
  ]);

  constructor() {
    effect(() => {
      const { weakPointLine } = this.diagnosis();
      // What was typed and not saved stays.
      if (!this.line.dirty) this.line.reset(weakPointLine);
    });
  }

  hasUnsavedChanges(): boolean {
    const { canEdit, weakPointLine } = this.diagnosis();
    return canEdit && this.line.dirty && this.line.value !== weakPointLine;
  }

  protected save(event: Event): void {
    event.preventDefault();
    this.line.markAsTouched();
    // The same number again would only mark the school's line as changed.
    if (this.line.invalid || this.line.value === this.diagnosis().weakPointLine) return;
    this.change(this.line.value);
  }

  /** Null goes back to the school's line. */
  protected change(line: number | null): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.setWeakPointLine(this.diagnosis(), line).subscribe({
      next: (d) => {
        this.busy.set(false);
        this.line.reset(d.weakPointLine);
        this.changed.emit(d);
        this.notifications.success('diagnosis.saved');
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutdated(e)) this.outdated.emit(e);
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
