import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, formatAppDate } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import {
  Iep,
  IepCareTeamMember,
  IepObjective,
  MeasurementType,
  NOTE_MAX,
} from '../data-access/models';
import { objectiveOf } from '../ui/free-points';
import { IepPersonPipe } from '../ui/iep-ui';

export type ObjectiveAction = 'responsible' | 'baseline' | 'stop' | 'reject';

/** What the API says of each of them, by the caller. */
export const ACTION_RIGHTS = {
  responsible: 'canChangeResponsible',
  baseline: 'canCorrectBaseline',
  stop: 'canStop',
  reject: 'canDecide',
} as const satisfies Record<ObjectiveAction, keyof IepObjective>;

/** The limits are those of the API. */
const HIGHEST: Record<MeasurementType, number> = {
  Rating: 10,
  PercentCorrect: 100,
  Quantity: 1_000_000,
};

const notBlank = ({ value }: AbstractControl<string>): ValidationErrors | null =>
  value.trim() ? null : { required: true };

/** What a Supervisor does with one objective: another responsible person, a corrected baseline, a stop or a rejection. */
@Component({
  selector: 'app-objective-action-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    IepPersonPipe,
    MatButton,
    MatFormField,
    MatInput,
    MatOption,
    MatSelect,
  ],
  template: `
    @let id = objective().id;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <p class="muted">{{ 'iep.actions.' + action() + '.hint' | transloco }}</p>
      @if (action() === 'responsible') {
        @if (candidates().length) {
          <app-form-field
            [label]="'iep.objectives.responsible' | transloco"
            [for]="'responsible-' + id"
            [required]="true"
            [control]="form.controls.userId"
          >
            <mat-form-field>
              <mat-select
                [id]="'responsible-' + id"
                [aria-labelledby]="'responsible-' + id + '-label'"
                formControlName="userId"
              >
                @for (m of candidates(); track m.user.id) {
                  <mat-option [value]="m.user.id">{{ m.user | iepPerson }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        } @else {
          <p role="status">{{ 'iep.actions.responsible.none' | transloco }}</p>
        }
      } @else {
        @if (action() === 'baseline') {
          <div class="form-grid">
            <app-form-field
              [label]="'iep.objectives.baseline' | transloco"
              [for]="'baseline-' + id"
              [required]="true"
              [hint]="'iep.measurementTypes.' + objective().measurementType | transloco"
              [control]="form.controls.baseline"
            >
              <mat-form-field>
                <input
                  matInput
                  type="number"
                  step="any"
                  dir="ltr"
                  aria-required="true"
                  [id]="'baseline-' + id"
                  formControlName="baseline"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'iep.actions.baseline.on' | transloco"
              [for]="'baseline-on-' + id"
              [required]="true"
              [control]="form.controls.baselineOn"
            >
              <mat-form-field>
                <input
                  matInput
                  type="date"
                  aria-required="true"
                  [id]="'baseline-on-' + id"
                  [max]="today"
                  formControlName="baselineOn"
                />
              </mat-form-field>
            </app-form-field>
          </div>
        }
        <app-form-field
          class="reason"
          [label]="'iep.actions.reason' | transloco"
          [for]="'reason-' + id"
          [required]="true"
          [hint]="'iep.actions.reasonHint' | transloco: { max }"
          [control]="form.controls.reason"
        >
          <mat-form-field>
            <textarea
              matInput
              rows="3"
              dir="auto"
              aria-required="true"
              [id]="'reason-' + id"
              formControlName="reason"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      }
      <div class="form-actions">
        <button matButton type="button" [disabled]="store.busy()" (click)="closed.emit()">
          {{ 'common.cancel' | transloco }}
        </button>
        @if (action() !== 'responsible' || candidates().length) {
          <button
            matButton="filled"
            type="submit"
            [class.danger]="action() === 'stop' || action() === 'reject'"
            [disabled]="store.busy()"
          >
            {{ 'iep.actions.' + action() + '.send' | transloco }}
          </button>
        }
      </div>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .reason {
      display: block;
    }
    .form-grid + .reason {
      margin-block-start: 16px;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ObjectiveActionForm implements OnInit, HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly settings = inject(EffectiveSettingsService);
  protected readonly store = inject(IepStore);

  readonly objective = input.required<IepObjective>();
  readonly action = input.required<ObjectiveAction>();
  readonly members = input.required<readonly IepCareTeamMember[]>();
  readonly closed = output<void>();

  protected readonly max = NOTE_MAX;
  /** Where the school is, which can be a day away from the computer. */
  protected readonly today = formatAppDate(new Date(), 'date', {
    timeZone: this.settings.timeZone(),
    dateFormat: 'yyyy-MM-dd',
    calendar: 'gregorian',
  });
  protected readonly error = signal<string | null>(null);
  protected readonly candidates = computed(() => this.members().filter((m) => m.hasAccess));
  protected readonly form = new FormGroup({
    userId: new FormControl<string | null>(null, Validators.required),
    baseline: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    baselineOn: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        ({ value }) =>
          value > this.today ? { api: { code: 'iep.errors.objectives.baseline_in_future' } } : null,
      ],
    }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(NOTE_MAX)],
    }),
  });

  ngOnInit(): void {
    const { userId, baseline, baselineOn, reason } = this.form.controls;
    const objective = this.objective();
    const action = this.action();
    if (action === 'responsible') {
      reason.disable();
      const now = this.candidates().find((m) => m.user.id === objective.responsible?.id);
      userId.reset(now?.user.id ?? null);
    } else {
      userId.disable();
    }
    if (action === 'baseline') {
      baseline.addValidators((control) =>
        Validators.max(HIGHEST[this.objective().measurementType])(control),
      );
      baseline.reset(objective.baseline);
      baselineOn.reset(objective.baselineOn ?? '');
    } else {
      baseline.disable();
      baselineOn.disable();
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected save(): void {
    // Somebody can have changed the measure since.
    if (this.action() === 'baseline') this.form.controls.baseline.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    // The person who has it already.
    if (!this.form.dirty) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    const { id } = this.objective();
    const right = ACTION_RIGHTS[this.action()];
    this.store.save((iep) => this.send(iep, id), {
      done: () => this.closed.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => !!objectiveOf(iep, id)?.[right],
    });
  }

  private send(iep: Iep, id: string): Observable<Iep> {
    const { userId, baseline, baselineOn, reason: typed } = this.form.getRawValue();
    const reason = typed.trim();
    switch (this.action()) {
      case 'responsible':
        return this.api.changeResponsible(iep, id, userId!);
      case 'baseline':
        return this.api.correctBaseline(iep, id, { baseline: baseline!, baselineOn, reason });
      case 'stop':
        return this.api.stopObjective(iep, id, reason);
      case 'reject':
        return this.api.rejectObjective(iep, id, reason);
    }
  }
}
