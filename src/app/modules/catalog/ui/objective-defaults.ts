import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';

/** The highest rating, and so the target of a rated objective until the maintainer sets another. */
export const HIGHEST_RATING = 10;
const MAX_SESSIONS = 100;

/** Reach the target in this many sessions, in a row or not. */
export interface MasteryRule {
  sessions: number;
  consecutive: boolean;
}

const OUT_OF_RANGE: ValidationErrors = { api: { code: 'validation.out_of_range' } };

/** What is wrong with a target of this measurement type. Only a percent has no default to fall back on. */
export function targetError(type: string, target: number | null): ValidationErrors | null {
  if (target === null) {
    return type === 'PercentCorrect' ? { required: true } : null;
  }
  switch (type) {
    case 'Rating':
      return Number.isInteger(target) && target >= 1 && target <= HIGHEST_RATING
        ? null
        : OUT_OF_RANGE;
    case 'PercentCorrect':
      return target > 0 && target <= 100 ? null : OUT_OF_RANGE;
    default:
      return target >= 0 ? null : OUT_OF_RANGE;
  }
}

export function masteryRuleText(rule: MasteryRule, t: (key: string) => string): string {
  const order = rule.consecutive ? 'consecutive' : 'any';
  return `${t('catalog.objectives.masteryRule.sessions')}: ${rule.sessions} · ${t(`catalog.objectives.masteryRule.${order}`)}`;
}

/**
 * The default target of an objective, checked against its measurement type. Another type starts from its own
 * default: 10 for a rating, none for the others, so that a quantity takes the target of its skill item. The type's
 * field must come before this one in the config: a loaded entry sets the type first, then the target.
 */
@Component({
  selector: 'app-objective-target-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, MatFormField, MatInput, MatSuffix],
  template: `
    <mat-form-field>
      <input
        matInput
        type="number"
        id="attr-target"
        step="any"
        dir="ltr"
        aria-describedby="attr-target-hint"
        [formControl]="target()"
      />
      @if (type() === 'PercentCorrect') {
        <span matTextSuffix>%</span>
      }
    </mat-form-field>
    <div class="hint" id="attr-target-hint">
      {{ 'catalog.objectives.targetHints.' + type() | transloco }}
    </div>
  `,
  styles: `
    .hint {
      margin-block-start: 8px;
      font-size: 12px;
      color: var(--color-text-muted);
    }
  `,
})
export class ObjectiveTargetField implements OnInit {
  readonly control = input.required<AbstractControl>();
  readonly form = input.required<FormGroup>();
  /** Passed by the definition form to every custom field; unused here. */
  readonly field = input<unknown>();

  protected readonly target = computed(() => this.control() as FormControl<number | null>);
  protected readonly type = signal('Rating');
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const target = this.target();
    const type = this.form().get('attributes.measurementType')!;
    this.type.set(type.value ?? 'Rating');
    target.setValidators(() => targetError(this.type(), target.value));
    target.updateValueAndValidity({ emitEvent: false });
    type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value: string) => {
      this.type.set(value ?? 'Rating');
      target.setValue(this.type() === 'Rating' ? HIGHEST_RATING : null);
    });
  }
}

/** The default mastery rule of an objective. Without a number of sessions there is none: the control holds null. */
@Component({
  selector: 'app-mastery-rule-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, MatFormField, MatInput, MatSelect, MatOption],
  template: `
    <div class="rule" [formGroup]="rule">
      <mat-form-field>
        <input
          matInput
          type="number"
          id="attr-masteryRule"
          formControlName="sessions"
          min="1"
          dir="ltr"
          [placeholder]="'catalog.objectives.masteryRule.sessions' | transloco"
          [attr.aria-label]="
            ('catalog.fields.masteryRule' | transloco) +
            ' · ' +
            ('catalog.objectives.masteryRule.sessions' | transloco)
          "
        />
      </mat-form-field>
      <mat-form-field>
        <mat-select
          id="attr-masteryRule-consecutive"
          formControlName="consecutive"
          [aria-label]="'catalog.objectives.masteryRule.order' | transloco"
        >
          <mat-option [value]="true">{{
            'catalog.objectives.masteryRule.consecutive' | transloco
          }}</mat-option>
          <mat-option [value]="false">{{
            'catalog.objectives.masteryRule.any' | transloco
          }}</mat-option>
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: `
    .rule {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    @media (max-width: 768px) {
      .rule {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class MasteryRuleField implements OnInit {
  readonly control = input.required<AbstractControl>();
  readonly field = input<{ required?: boolean }>();
  /** Passed by the definition form to every custom field; unused here. */
  readonly form = input<unknown>();

  protected readonly rule = new FormGroup({
    sessions: new FormControl<number | null>(null),
    consecutive: new FormControl(true, { nonNullable: true }),
  });
  private readonly destroyRef = inject(DestroyRef);
  /** What this editor last wrote, to tell its own changes from a value loaded by the form. */
  private written: MasteryRule | null = null;

  ngOnInit(): void {
    const control = this.control();
    this.load(control.value);
    control.setValidators(() => {
      const sessions = (control.value as MasteryRule | null)?.sessions;
      if (sessions === undefined && this.field()?.required) return { required: true };
      return sessions === undefined ||
        (Number.isInteger(sessions) && sessions >= 1 && sessions <= MAX_SESSIONS)
        ? null
        : OUT_OF_RANGE;
    });
    control.updateValueAndValidity({ emitEvent: false });
    control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      if (value !== this.written) this.load(value);
    });
    this.rule.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const { sessions, consecutive } = this.rule.getRawValue();
      this.written = sessions === null ? null : { sessions, consecutive };
      control.markAsDirty();
      control.setValue(this.written);
    });
  }

  private load(value: MasteryRule | null): void {
    this.rule.reset(value ?? { sessions: null, consecutive: true }, { emitEvent: false });
  }
}
