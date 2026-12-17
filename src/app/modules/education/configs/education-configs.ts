import { DefinitionField, DefinitionScreenConfig } from '@shared';
import { P } from '../data-access/permissions';

const T = (key: string) => `education.${key}`;
const f = (
  key: string,
  kind: DefinitionField['kind'],
  extra: Partial<DefinitionField> = {},
): DefinitionField => ({
  key,
  kind,
  labelKey: T(`fields.${key}`),
  ...extra,
});

const base = (
  type: string,
  i18n: string,
  icon: string,
  rest: Partial<DefinitionScreenConfig> = {},
): DefinitionScreenConfig => ({
  type: `education.${type}`,
  i18n: T(i18n),
  icon,
  permissions: { view: P.structureView, manage: P.structureManage },
  fields: [],
  ...rest,
});

export const STAGES = base('stage', 'stages', 'stairs', {
  ordered: true,
  fields: [
    f('ageMinMonths', 'number', {
      min: 0,
      max: 360,
      integer: true,
      hintKey: T('stages.ageHint'),
      column: true,
    }),
    f('ageMaxMonths', 'number', { min: 0, max: 360, integer: true, column: true }),
  ],
  children: [{ type: 'education.grade', labelKey: T('grades.title'), ordered: true }],
  childCountKey: T('fields.grades'),
  noteKey: T('stages.note'),
});

/** Students plan S14/G4: the result layout of a grade or programme (a grade subject may override it). */
export const RESULT_LAYOUTS = ['TermAverages', 'WeightedMarks', 'MasteryLevels'] as const;
const resultLayout = (): DefinitionField =>
  f('resultLayout', 'enum', {
    options: RESULT_LAYOUTS,
    optionsKey: T('resultLayouts'),
    hintKey: T('fields.resultLayoutHint'),
  });

export const GRADES = base('grade', 'grades', 'format_list_numbered', {
  ordered: true,
  fields: [resultLayout()],
  parent: { types: ['education.stage'], required: true, labelKey: T('fields.stage') },
});

export const SUBJECTS = base('subject', 'subjects', 'menu_book');

export const PROGRAMS = base('program', 'programs', 'auto_stories', {
  noteKey: T('programs.note'),
  fields: [
    f('duration', 'duration', { options: ['Weeks', 'Months', 'Years'], min: 1, max: 120 }),
    f('objectives', 'localizedText', {
      rows: 3,
      maxLength: 4000,
      sectionKey: T('programs.sections.goals'),
    }),
    f('eligibility', 'localizedText', { rows: 3, maxLength: 4000 }),
    resultLayout(),
    f('stages', 'links', {
      targetType: 'education.stage',
      sectionKey: T('programs.sections.structure'),
      hintKey: T('programs.structureHint'),
    }),
    f('grades', 'links', { targetType: 'education.grade' }),
    f('subjects', 'links', { targetType: 'education.subject' }),
    f('diagnosisCategories', 'links', {
      targetType: 'diagnosis.category',
      sectionKey: T('programs.sections.development'),
    }),
    f('specializations', 'links', { targetType: 'education.specialization' }),
  ],
});

/** Professional specializations of teachers and programmes (moved from the Catalog, Diagnosis v2 O2). */
export const SPECIALIZATIONS = base('specialization', 'specializations', 'workspace_premium', {
  ordered: true,
  noteKey: T('specializations.note'),
});

export const EDUCATION_CONFIGS = [STAGES, GRADES, SUBJECTS, PROGRAMS, SPECIALIZATIONS];
