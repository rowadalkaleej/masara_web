import { DefinitionField, DefinitionScreenConfig } from '@shared';
import { P } from '../data-access/permissions';
import { MasteryField, MasteryView } from '../ui/mastery';
import { ScaleLevelsField, ScaleLevelsView } from '../ui/scale-levels';

/** Value lists of the Catalog's attributes, as the API defines them (Catalog.Contracts). */
export const V = {
  classificationSystems: ['None', 'ICD10', 'ICD11', 'DSM5TR', 'Other'],
  dimensions: ['Achievement', 'Independence'],
  measurementKinds: [
    'AchievementLevel',
    'IndependenceLevel',
    'Percentage',
    'Frequency',
    'Duration',
    'TrialBased',
    'Binary',
    'NumericalRating',
    'TaskCompletion',
    'ResponseTime',
  ],
  scaleKinds: ['AchievementLevel', 'IndependenceLevel', 'Binary', 'NumericalRating'],
  units: ['Seconds', 'Minutes', 'Count', 'Percent', 'Steps', 'Trials'],
  responseModes: [
    'Verbal',
    'Sign',
    'AAC',
    'PictureExchange',
    'Gesture',
    'Pointing',
    'Written',
    'Typing',
    'Other',
  ],
  assessmentNatures: ['FormalDiagnostic', 'Educational'],
  planRoles: ['Overarching', 'Component'],
  deliveryMethods: ['Individual', 'Group', 'Both'],
  periodUnits: ['Weeks', 'Months', 'Years'],
} as const;

const T = (key: string) => `catalog.${key}`;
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
const oneOf = (key: string, list: keyof typeof V, extra: Partial<DefinitionField> = {}) =>
  f(key, 'enum', { options: V[list], optionsKey: T(`values.${list}`), ...extra });
const links = (key: string, targetType: string, extra: Partial<DefinitionField> = {}) =>
  f(key, 'links', { targetType, ...extra });

const base = (
  type: string,
  i18n: string,
  icon: string,
  manage: string,
  rest: Partial<DefinitionScreenConfig> = {},
): DefinitionScreenConfig => ({
  type: `catalog.${type}`,
  i18n: T(i18n),
  icon,
  permissions: { view: P.view, manage, review: P.review },
  fields: [],
  ...rest,
});

export const DIAGNOSIS_CATEGORIES = base(
  'diagnosis_category',
  'diagnosisCategories',
  'account_tree',
  P.diagnosesManage,
  {
    ordered: true,
    parent: {
      types: ['catalog.diagnosis_category'],
      required: false,
      labelKey: T('fields.parentCategory'),
    },
    children: [
      {
        type: 'catalog.diagnosis_category',
        labelKey: T('diagnosisCategories.subcategories'),
        ordered: true,
      },
      { type: 'catalog.diagnosis', labelKey: T('diagnoses.title') },
    ],
    childCountKey: T('fields.items'),
    noteKey: T('diagnoses.note'),
  },
);

export const DIAGNOSES = base('diagnosis', 'diagnoses', 'medical_information', P.diagnosesManage, {
  parent: { types: ['catalog.diagnosis_category'], required: true, labelKey: T('fields.category') },
  noteKey: T('diagnoses.note'),
  fields: [
    oneOf('classificationSystem', 'classificationSystems', {
      required: true,
      column: true,
      filter: true,
    }),
    f('classificationSystemOther', 'text', {
      maxLength: 100,
      required: true,
      visibleWhen: (a) => a['classificationSystem'] === 'Other',
    }),
    f('classificationCode', 'text', {
      maxLength: 20,
      required: true,
      column: true,
      visibleWhen: (a) => !!a['classificationSystem'] && a['classificationSystem'] !== 'None',
    }),
  ],
});

export const SUPPORT_LEVELS = base(
  'support_level',
  'supportLevels',
  'stairs',
  P.measurementManage,
  {
    ordered: true,
    noteKey: T('supportLevels.note'),
  },
);

export const SPECIALIZATIONS = base(
  'specialization',
  'specializations',
  'badge',
  P.servicesManage,
  {
    noteKey: T('specializations.note'),
  },
);

export const DOMAINS = base('domain', 'domains', 'psychology', P.developmentManage, {
  ordered: true,
  fields: [f('scope', 'localizedText', { rows: 3 })],
  children: [
    { type: 'catalog.skill_category', labelKey: T('skillCategories.title'), ordered: true },
    {
      type: 'catalog.developmental_level',
      labelKey: T('developmentalLevels.title'),
      ordered: true,
    },
  ],
  childCountKey: T('fields.items'),
});

export const SKILL_CATEGORIES = base(
  'skill_category',
  'skillCategories',
  'category',
  P.developmentManage,
  {
    ordered: true,
    parent: {
      types: ['catalog.domain', 'catalog.skill_category'],
      required: true,
      labelKey: T('fields.parentDomainOrCategory'),
    },
    children: [
      {
        type: 'catalog.skill_category',
        labelKey: T('skillCategories.subcategories'),
        ordered: true,
      },
      { type: 'catalog.skill', labelKey: T('skills.title'), ordered: true },
    ],
    childCountKey: T('fields.items'),
  },
);

export const DEVELOPMENTAL_LEVELS = base(
  'developmental_level',
  'developmentalLevels',
  'trending_up',
  P.developmentManage,
  {
    ordered: true,
    parent: { types: ['catalog.domain'], required: true, labelKey: T('fields.domain') },
    noteKey: T('developmentalLevels.note'),
    fields: [
      f('expectedAbilities', 'localizedText', { rows: 3 }),
      links('recommendedSkills', 'catalog.skill'),
    ],
  },
);

export const EVALUATION_SCALES = base(
  'evaluation_scale',
  'scales',
  'linear_scale',
  P.measurementManage,
  {
    revisioned: true,
    fields: [
      oneOf('dimension', 'dimensions', { required: true, column: true, filter: true }),
      f('levels', 'custom', { required: true, component: ScaleLevelsField, view: ScaleLevelsView }),
    ],
  },
);

export const MEASUREMENT_METHODS = base(
  'measurement_method',
  'measurementMethods',
  'straighten',
  P.measurementManage,
  {
    fields: [
      oneOf('kind', 'measurementKinds', { required: true, column: true, filter: true }),
      oneOf('dimension', 'dimensions', {
        column: true,
        filter: true,
        hintKey: T('measurementMethods.dimensionHint'),
        visibleWhen: () => false,
      }),
      f('scale', 'reference', {
        targetType: 'catalog.evaluation_scale',
        required: true,
        visibleWhen: (a) => V.scaleKinds.includes(a['kind'] as never),
      }),
      oneOf('unit', 'units', {
        visibleWhen: (a) => !!a['kind'] && !V.scaleKinds.includes(a['kind'] as never),
      }),
      f('min', 'number', {
        visibleWhen: (a) => !!a['kind'] && !V.scaleKinds.includes(a['kind'] as never),
      }),
      f('max', 'number', {
        visibleWhen: (a) => !!a['kind'] && !V.scaleKinds.includes(a['kind'] as never),
      }),
    ],
  },
);

export const SKILLS = base('skill', 'skills', 'checklist', P.developmentManage, {
  ordered: true,
  revisioned: true,
  parent: { types: ['catalog.skill_category'], required: true, labelKey: T('fields.category') },
  fields: [
    f('observableBehavior', 'localizedText', { required: true, rows: 3 }),
    f('developmentalLevel', 'reference', {
      targetType: 'catalog.developmental_level',
      hintKey: T('skills.levelHint'),
    }),
    f('subject', 'reference', { targetType: 'education.subject' }),
    f('gradeEquivalent', 'reference', { targetType: 'education.grade' }),
    f('mastery', 'custom', { component: MasteryField, view: MasteryView }),
    f('responseModes', 'enumSet', {
      options: V.responseModes,
      optionsKey: T('values.responseModes'),
    }),
    links('prerequisites', 'catalog.skill'),
    links('methods', 'catalog.measurement_method'),
  ],
});

export const ASSESSMENT_TYPES = base(
  'assessment_type',
  'assessmentTypes',
  'assignment',
  P.servicesManage,
  {
    fields: [
      oneOf('nature', 'assessmentNatures', {
        required: true,
        column: true,
        filter: true,
        hintKey: T('assessmentTypes.natureHint'),
      }),
      f('purpose', 'localizedText', { required: true, rows: 3 }),
      f('onDemand', 'boolean'),
      f('frequency', 'duration', {
        options: V.periodUnits,
        min: 1,
        max: 120,
        visibleWhen: (a) => a['onDemand'] !== true,
      }),
      links('domains', 'catalog.domain', { sectionKey: T('sections.links') }),
      links('skillCategories', 'catalog.skill_category'),
      links('skills', 'catalog.skill'),
      links('methods', 'catalog.measurement_method'),
      links('scales', 'catalog.evaluation_scale'),
      links('specializations', 'catalog.specialization'),
    ],
  },
);

export const PLAN_TYPES = base('plan_type', 'planTypes', 'description', P.servicesManage, {
  fields: [
    oneOf('role', 'planRoles', { required: true, column: true, filter: true }),
    f('duration', 'duration', { options: V.periodUnits, min: 1, max: 120 }),
    f('reviewFrequency', 'duration', { options: V.periodUnits, min: 1, max: 120 }),
    links('domains', 'catalog.domain', { sectionKey: T('sections.links') }),
    links('skillCategories', 'catalog.skill_category'),
    links('specializations', 'catalog.specialization'),
    links('methods', 'catalog.measurement_method'),
    links('interventions', 'catalog.intervention_type'),
    links('strategies', 'catalog.teaching_strategy'),
    links('assistiveTools', 'catalog.assistive_tool'),
  ],
});

export const INTERVENTION_TYPES = base(
  'intervention_type',
  'interventionTypes',
  'healing',
  P.servicesManage,
  {
    fields: [
      f('objectives', 'localizedText', { rows: 3, maxLength: 4000 }),
      oneOf('deliveryMethod', 'deliveryMethods', { required: true, column: true, filter: true }),
      f('sessionMinutes', 'number', { min: 5, max: 240, integer: true }),
      links('domains', 'catalog.domain', { sectionKey: T('sections.links') }),
      links('specializations', 'catalog.specialization'),
      links('planTypes', 'catalog.plan_type'),
      links('assistiveTools', 'catalog.assistive_tool'),
    ],
  },
);

export const TEACHING_STRATEGIES = base(
  'teaching_strategy',
  'strategies',
  'lightbulb',
  P.servicesManage,
  {
    fields: [
      f('objectives', 'localizedText', { rows: 3, maxLength: 4000 }),
      f('guidance', 'localizedText', { rows: 4, maxLength: 4000 }),
      links('domains', 'catalog.domain', { sectionKey: T('sections.links') }),
      links('skillCategories', 'catalog.skill_category'),
      links('skills', 'catalog.skill'),
      links('planTypes', 'catalog.plan_type'),
    ],
  },
);

export const ASSISTIVE_TOOL_CATEGORIES = base(
  'assistive_tool_category',
  'toolCategories',
  'inventory_2',
  P.servicesManage,
  {
    ordered: true,
    children: [{ type: 'catalog.assistive_tool', labelKey: T('tools.title') }],
    childCountKey: T('fields.items'),
  },
);

export const ASSISTIVE_TOOLS = base('assistive_tool', 'tools', 'accessible', P.servicesManage, {
  parent: {
    types: ['catalog.assistive_tool_category'],
    required: true,
    labelKey: T('fields.category'),
  },
  noteKey: T('tools.note'),
  fields: [
    f('purpose', 'localizedText', { rows: 2 }),
    f('guidance', 'localizedText', { rows: 3, maxLength: 4000 }),
    links('domains', 'catalog.domain', { sectionKey: T('sections.links') }),
    links('interventionTypes', 'catalog.intervention_type'),
    links('planTypes', 'catalog.plan_type'),
  ],
});
