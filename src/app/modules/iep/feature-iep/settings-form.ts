import { FormControl, FormGroup, Validators } from '@angular/forms';
import { wholeNumber } from '@shared';
import {
  GUARDIAN_PARTS,
  GuardianPart,
  IEP_LENGTHS,
  IepLength,
  IepSettingsValues,
  SECTION_STATES,
  SectionState,
} from '../data-access/models';

/** The limits are those of the API. */
const MAX_DAYS = 365;
const MAX_MONTHS = 60;
const MAX_SESSIONS = 100;

const number = (min: number, max: number, required = true) =>
  new FormControl<number | null>(null, [
    ...(required ? [Validators.required] : []),
    wholeNumber,
    Validators.min(min),
    Validators.max(max),
  ]);
const section = () => new FormControl<SectionState>('Hidden', { nonNullable: true });

/** The settings as one form: the mastery rule is two fields, and the months count only with their length. */
export function settingsForm() {
  return new FormGroup({
    length: new FormControl<IepLength>('EndOfAcademicYear', { nonNullable: true }),
    lengthMonths: number(1, MAX_MONTHS),
    noticeDays: number(0, MAX_DAYS),
    graceDays: number(0, MAX_DAYS),
    guardianSees: new FormControl<GuardianPart[]>([], { nonNullable: true }),
    masterySessions: number(1, MAX_SESSIONS),
    masteryConsecutive: new FormControl(true, { nonNullable: true }),
    followUpCheckDays: number(1, MAX_DAYS, false),
    sessionsWithoutImprovement: number(1, MAX_SESSIONS, false),
    daysWithoutSession: number(1, MAX_DAYS, false),
    familyRole: section(),
    behaviourPlan: section(),
    transitionPlan: section(),
    consultation: section(),
  });
}
export type SettingsForm = ReturnType<typeof settingsForm>;
type FormValue = ReturnType<SettingsForm['getRawValue']>;
type FieldKey = keyof FormValue;

/** A field of the form. A number that is not `required` is a rule that can be off. */
export type SettingField = { key: FieldKey; required?: boolean } & (
  | { kind: 'number'; inDays?: boolean }
  | { kind: 'choice' | 'choices'; options: readonly unknown[]; textKey: string }
);

const count = (key: FieldKey, required = true): SettingField => ({ key, kind: 'number', required });
const days = (key: FieldKey, required = true): SettingField => ({
  key,
  kind: 'number',
  required,
  inDays: true,
});
const state = (key: FieldKey): SettingField => ({
  key,
  kind: 'choice',
  required: true,
  options: SECTION_STATES,
  textKey: 'iep.sectionStates.',
});

/** The fields by heading, in the order of `SETTING_GROUPS`. */
export const SETTING_FIELDS: readonly { key: string; fields: readonly SettingField[] }[] = [
  {
    key: 'dates',
    fields: [
      {
        key: 'length',
        kind: 'choice',
        required: true,
        options: IEP_LENGTHS,
        textKey: 'iep.lengths.',
      },
      count('lengthMonths'),
      days('noticeDays'),
      days('graceDays'),
    ],
  },
  {
    key: 'guardian',
    fields: [
      {
        key: 'guardianSees',
        kind: 'choices',
        options: GUARDIAN_PARTS,
        textKey: 'iep.guardianParts.',
      },
    ],
  },
  {
    key: 'progress',
    fields: [
      count('masterySessions'),
      {
        key: 'masteryConsecutive',
        kind: 'choice',
        required: true,
        options: [true, false],
        textKey: 'iep.order.',
      },
      days('followUpCheckDays', false),
      count('sessionsWithoutImprovement', false),
      count('daysWithoutSession', false),
    ],
  },
  {
    key: 'sections',
    fields: [
      state('familyRole'),
      state('behaviourPlan'),
      state('transitionPlan'),
      state('consultation'),
    ],
  },
];

export function toFormValue({
  masteryRule,
  length,
  lengthMonths,
  noticeDays,
  graceDays,
  guardianSees,
  followUpCheckDays,
  sessionsWithoutImprovement,
  daysWithoutSession,
  familyRole,
  behaviourPlan,
  transitionPlan,
  consultation,
}: IepSettingsValues): FormValue {
  return {
    length,
    lengthMonths,
    noticeDays,
    graceDays,
    guardianSees,
    masterySessions: masteryRule.sessions,
    masteryConsecutive: masteryRule.consecutive,
    followUpCheckDays,
    sessionsWithoutImprovement,
    daysWithoutSession,
    familyRole,
    behaviourPlan,
    transitionPlan,
    consultation,
  };
}

/** All of them, as the API wants them. Only of a valid form. */
export function toSettings({
  masterySessions,
  masteryConsecutive,
  ...value
}: FormValue): IepSettingsValues {
  return {
    ...value,
    lengthMonths: value.length === 'Months' ? value.lengthMonths : null,
    noticeDays: value.noticeDays!,
    graceDays: value.graceDays!,
    masteryRule: { sessions: masterySessions!, consecutive: masteryConsecutive },
  };
}
