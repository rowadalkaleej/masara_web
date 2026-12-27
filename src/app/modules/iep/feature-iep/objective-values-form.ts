import { AbstractControl, FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { wholeNumber } from '@shared';
import { Direction, IepObjective, MeasurementType, ObjectiveValues } from '../data-access/models';
import { fillUntouched, numberControl, textControl } from './controls';

/** The limits are those of the API. */
export const HIGHEST: Record<MeasurementType, number> = {
  Rating: 10,
  PercentCorrect: 100,
  Quantity: 1_000_000,
};
const MAX_ATTEMPTS = 1000;
const MAX_SESSIONS = 100;
const MAX_PRIORITY = 999;
const MAX_UNIT = 50;
/** What the API takes when none is sent. */
const DEFAULT_MINIMUM_ATTEMPTS = 5;

const TARGET_RULES: Record<MeasurementType, ValidatorFn[]> = {
  Rating: [wholeNumber, Validators.min(1), Validators.max(HIGHEST.Rating)],
  PercentCorrect: [
    ({ value }) => (value !== null && value <= 0 ? { min: true } : null),
    Validators.max(HIGHEST.PercentCorrect),
  ],
  Quantity: [Validators.min(0), Validators.max(HIGHEST.Quantity)],
};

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
    unitAr: textControl(MAX_UNIT),
    unitEn: textControl(MAX_UNIT),
    direction: new FormControl<Direction | null>(null, Validators.required),
    trials: numberControl(1, MAX_ATTEMPTS, enoughTrials),
    minimumAttempts: numberControl(1, MAX_ATTEMPTS),
    masterySessions: numberControl(1, MAX_SESSIONS, Validators.required),
    masteryConsecutive: new FormControl(true, { nonNullable: true }),
    strategyId: new FormControl<string | null>(null),
    priority: numberControl(1, MAX_PRIORITY),
  });
}
export type ObjectiveValuesForm = ReturnType<typeof objectiveValuesForm>;
type Key = keyof ObjectiveValuesForm['controls'];

/** Fields that mean something together. */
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
    type === o.measurementType ? o.target : type === 'Rating' ? HIGHEST.Rating : null,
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
  fillUntouched(form, values, GROUPS);
  askFor(form, form.controls.measurementType.value);
}

/**
 * Asks only for the target and the mastery rule, because nothing else changes of a Mastered objective. A target that was typed for another
 * measure means nothing in the one that stays.
 */
export function fillTarget(form: ObjectiveValuesForm, o: IepObjective): void {
  const c = form.controls;
  const asked = new Set<AbstractControl>([c.target, c.masterySessions, c.masteryConsecutive]);
  const rest = Object.values(c).filter((control) => !asked.has(control));
  if (c.measurementType.value !== o.measurementType) c.target.reset();
  for (const control of rest) control.markAsPristine();
  c.measurementType.setValue(o.measurementType);
  fillValues(form, o);
  for (const control of rest) control.disable();
}

/** What a Mastered objective has, with the target and the mastery rule of a valid form. */
export function toTarget(form: ObjectiveValuesForm, o: IepObjective): ObjectiveValues {
  const { target, masterySessions, masteryConsecutive } = form.getRawValue();
  const { measurementType, unit, direction, trials, minimumAttempts, priority } = o;
  return {
    ...{ measurementType, unit, direction, trials, minimumAttempts, priority },
    target: target!,
    masteryRule: { sessions: masterySessions!, consecutive: masteryConsecutive },
    strategyId: o.suggestedStrategy?.id ?? null,
    pointIds: o.points.map((p) => p.id),
  };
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
