import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { wholeNumber } from '@shared';
import { Direction, IepObjective, MeasurementType, ObjectiveValues } from '../data-access/models';

/** The limits are those of the API. */
const HIGHEST_RATING = 10;
const MAX_ATTEMPTS = 1000;
const MAX_SESSIONS = 100;
const MAX_PRIORITY = 999;
const MAX_UNIT = 50;
/** What the API takes when none is sent. */
const DEFAULT_MINIMUM_ATTEMPTS = 5;

const TARGET_RULES: Record<MeasurementType, ValidatorFn[]> = {
  Rating: [wholeNumber, Validators.min(1), Validators.max(HIGHEST_RATING)],
  PercentCorrect: [
    ({ value }) => (value !== null && value <= 0 ? { min: true } : null),
    Validators.max(100),
  ],
  Quantity: [Validators.min(0), Validators.max(1_000_000)],
};

const number = (min: number, max: number, ...rest: ValidatorFn[]) =>
  new FormControl<number | null>(null, [
    ...rest,
    wholeNumber,
    Validators.min(min),
    Validators.max(max),
  ]);
const unit = () =>
  new FormControl('', {
    nonNullable: true,
    validators: [
      ({ value }) => (value.trim() ? null : { required: true }),
      Validators.maxLength(MAX_UNIT),
    ],
  });

/** With fewer trials than the minimum of attempts, no session would ever count. */
const enoughTrials: ValidatorFn = ({ value, parent }) =>
  value && value < (parent?.get('minimumAttempts')?.value ?? DEFAULT_MINIMUM_ATTEMPTS)
    ? { api: { code: 'iep.objectives.tooFewTrials' } }
    : null;

/** How an objective is measured and when it is mastered. The points it covers stand beside it. */
export function objectiveValuesForm() {
  return new FormGroup({
    measurementType: new FormControl<MeasurementType>('Rating', { nonNullable: true }),
    target: new FormControl<number | null>(null),
    unitAr: unit(),
    unitEn: unit(),
    direction: new FormControl<Direction | null>(null, Validators.required),
    trials: number(1, MAX_ATTEMPTS, enoughTrials),
    minimumAttempts: number(1, MAX_ATTEMPTS),
    masterySessions: number(1, MAX_SESSIONS, Validators.required),
    masteryConsecutive: new FormControl(true, { nonNullable: true }),
    strategyId: new FormControl<string | null>(null),
    priority: number(1, MAX_PRIORITY),
  });
}
export type ObjectiveValuesForm = ReturnType<typeof objectiveValuesForm>;
type Key = keyof ObjectiveValuesForm['controls'];

/** Fields that mean something together: what was typed in one of them keeps the others too. */
const GROUPS: readonly (readonly Key[])[] = [
  ['measurementType', 'target', 'unitAr', 'unitEn', 'direction', 'trials', 'minimumAttempts'],
  ['masterySessions', 'masteryConsecutive'],
  ['strategyId'],
  ['priority'],
];

/** Asks only for what belongs to the measurement type. */
function askFor({ controls: c }: ObjectiveValuesForm, type: MeasurementType): void {
  c.target.setValidators([Validators.required, ...TARGET_RULES[type]]);
  c.target.updateValueAndValidity();
  const use = (needed: boolean, controls: readonly FormControl[]) =>
    controls.forEach((control) => (needed ? control.enable() : control.disable()));
  use(type === 'Quantity', [c.unitAr, c.unitEn, c.direction]);
  use(type === 'PercentCorrect', [c.trials, c.minimumAttempts]);
}

/** Another measurement type: a target in the old measure means nothing in it. */
export function measureBy(form: ObjectiveValuesForm, type: MeasurementType, o: IepObjective): void {
  const { target } = form.controls;
  target.setValue(
    type === o.measurementType ? o.target : type === 'Rating' ? HIGHEST_RATING : null,
  );
  target.markAsUntouched();
  askFor(form, type);
}

/** Shows the values of the objective, but for what was typed and not saved. */
export function fillValues(form: ObjectiveValuesForm, o: IepObjective): void {
  const values: ReturnType<ObjectiveValuesForm['getRawValue']> = {
    measurementType: o.measurementType,
    target: o.target,
    unitAr: o.unit?.ar ?? '',
    unitEn: o.unit?.en ?? '',
    direction: o.direction,
    trials: o.trials,
    minimumAttempts: o.minimumAttempts ?? DEFAULT_MINIMUM_ATTEMPTS,
    masterySessions: o.masteryRule.sessions,
    masteryConsecutive: o.masteryRule.consecutive,
    strategyId: o.suggestedStrategy?.id ?? null,
    priority: o.priority,
  };
  for (const group of GROUPS) {
    if (group.some((key) => form.controls[key].dirty)) continue;
    for (const key of group) (form.controls[key] as FormControl).reset(values[key]);
  }
  askFor(form, form.controls.measurementType.value);
}

/** Only of a valid form. */
export function toValues(form: ObjectiveValuesForm, pointIds: string[]): ObjectiveValues {
  const v = form.getRawValue();
  const isQuantity = v.measurementType === 'Quantity';
  const isPercent = v.measurementType === 'PercentCorrect';
  return {
    measurementType: v.measurementType,
    unit: isQuantity ? { ar: v.unitAr.trim(), en: v.unitEn.trim() } : null,
    direction: isQuantity ? v.direction : null,
    target: v.target!,
    trials: isPercent ? v.trials : null,
    minimumAttempts: isPercent ? v.minimumAttempts : null,
    masteryRule: { sessions: v.masterySessions!, consecutive: v.masteryConsecutive },
    strategyId: v.strategyId,
    priority: v.priority,
    pointIds,
  };
}
