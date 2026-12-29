import { DefinitionField, DefinitionScreenConfig, DefinitionWarnings } from '@shared';
import { ACADEMIC } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';
import { SessionFormsApi } from '../data-access/session-forms.api';
import { ChecklistTabs } from '../feature-checklists/checklist-tabs';
import { MedicalLinks } from '../feature-medical-links/medical-links';
import { SessionFormVersions } from '../feature-session-forms/session-form-versions';
import { MasteryField, MasteryView } from '../ui/mastery';
import {
  HIGHEST_RATING,
  MasteryRule,
  MasteryRuleField,
  ObjectiveTargetField,
  masteryRuleText,
} from '../ui/objective-defaults';
import { ScaleLevelsField, ScaleLevelsView } from '../ui/scale-levels';
import {
  SessionAttachmentsField,
  SessionAttachmentsView,
  SessionQuestionsField,
  SessionQuestionsView,
  attachmentsText,
  questionsText,
} from '../ui/session-form-items';
import { SubtypesField, SubtypesView } from '../ui/subtypes';
import { SkillItemTabs } from '../feature-skill-items/skill-item-tabs';
import {
  CHECKLIST_VERSION,
  DEFAULT_TEMPLATE,
  SESSION_FORM_VERSION,
  STANDARD_SET_ENTRY,
} from './catalog-records';

/** The seeded template every IEP can start on. It fits every age, is always active and is never deleted. */
export function isStandardTemplate(entry: { code: string }): boolean {
  return entry.code === 'STANDARD';
}

/** Value lists of the Catalog's attributes, as the API defines them (Catalog.Contracts). */
export const V = {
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
  serviceModes: ['Individual', 'Group', 'Both'],
  accommodationTypes: [
    'Curriculum',
    'TeachingMethod',
    'ClassroomEnvironment',
    'Homework',
    'Tests',
    'AssistiveTechnology',
  ],
  periodUnits: ['Weeks', 'Months', 'Years'],
  skillItemTypes: ['Rating', 'Quantity', 'YesNo'],
  directions: ['HigherIsBetter', 'LowerIsBetter'],
  measurementTypes: ['Rating', 'Quantity', 'PercentCorrect'],
  templateLengths: ['EndOfAcademicYear', 'Months'],
  sectionStates: ['Hidden', 'Shown', 'Required'],
  guardianParts: [
    'GoalsAndObjectives',
    'Services',
    'Accommodations',
    'Progress',
    'Placement',
    'SupportServices',
    'TransitionPlan',
    'FamilyRole',
    'SessionDetailsAndNotes',
    'BehaviourPlan',
    'MedicalInformation',
    'PresentLevel',
    'FamilyPriorities',
    'StudentViews',
  ],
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

const ALL_AGES = T('ageRanges.allAges');
/** The Age ranges an entry fits. Every kind that can be linked to them shows them in its list, page and form. */
const ageRanges = (extra: Partial<DefinitionField> = {}) =>
  links('ageRanges', 'catalog.age_range', {
    column: true,
    emptyKey: ALL_AGES,
    hintKey: T('ageRanges.linkHint'),
    ...extra,
  });

/** A list that administrators maintain too. Only the Head Supervisor deletes from it. */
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
  permissions: { view: P.view, manage, review: P.review, delete: P.specialEducationManage },
  fields: [],
  ...rest,
});

/** The gaps of an entry, as in the catalog gaps list. One that another entry closes opens the form of a new one. */
const WARNINGS: DefinitionWarnings = {
  i18n: T('warnings'),
  fixes: {
    NoObjective: {
      type: 'catalog.objective',
      field: 'skillItems',
      labelKey: T('objectives.new'),
    },
    NoSessionForm: {
      type: 'catalog.session_form',
      field: 'discipline',
      labelKey: T('sessionForms.new'),
    },
  },
};

/**
 * An entry kind of the special education catalog. Every kind made here has the same life: a maintainer
 * deactivates and reactivates an entry, deletes one that nothing uses, and marks a seeded or loaded one reviewed.
 */
const specialEducation = (
  type: string,
  i18n: string,
  icon: string,
  rest: Partial<DefinitionScreenConfig>,
): DefinitionScreenConfig =>
  base(type, i18n, icon, P.specialEducationManage, {
    permissions: {
      view: P.view,
      manage: P.specialEducationManage,
      review: P.specialEducationManage,
    },
    reviewsImportsOnly: true,
    warnings: WARNINGS,
    records: [STANDARD_SET_ENTRY],
    ...rest,
  });

/**
 * What a medical category or diagnosis needs of its care team, and what it offers to its students. The tabs of its
 * page are the one place that shows and changes them; here they are for its history. Its session forms are not among
 * them: the form names its category or diagnosis.
 */
const MEDICAL_LINKS: DefinitionField[] = [
  links('requiredSpecializations', 'catalog.specialization', { onForm: false }),
  links('disciplines', 'catalog.discipline', { onForm: false }),
  links('skillItems', 'catalog.skill_item', { onForm: false }),
  links('tools', 'catalog.tool', { onForm: false }),
  links('services', 'catalog.service', { onForm: false }),
  links('accommodations', 'catalog.accommodation', { onForm: false }),
];

export const MEDICAL_CATEGORIES = specialEducation(
  'medical_category',
  'medicalCategories',
  'category',
  {
    noteKey: T('medicalCategories.note'),
    fields: MEDICAL_LINKS,
    entryTabs: MedicalLinks,
    children: [{ type: 'catalog.medical_diagnosis', labelKey: T('medicalDiagnoses.title') }],
    childCountKey: T('medicalDiagnoses.title'),
  },
);

export const MEDICAL_DIAGNOSES = specialEducation(
  'medical_diagnosis',
  'medicalDiagnoses',
  'diagnosis',
  {
    parent: {
      types: ['catalog.medical_category'],
      required: true,
      labelKey: T('medicalCategories.singular'),
    },
    noteKey: T('medicalDiagnoses.note'),
    entryTabs: MedicalLinks,
    fields: [
      f('icd10', 'text', { ltr: true, maxLength: 200 }),
      f('icd11', 'text', { ltr: true, maxLength: 200 }),
      f('dsm5Tr', 'text', { ltr: true, maxLength: 200 }),
      f('usesSeverity', 'boolean', { hintKey: T('medicalDiagnoses.severityHint') }),
      f('subtypes', 'custom', {
        component: SubtypesField,
        view: SubtypesView,
        hintKey: T('medicalDiagnoses.subtypesHint'),
      }),
      ...MEDICAL_LINKS,
    ],
  },
);

export const DISCIPLINES = specialEducation('discipline', 'disciplines', 'workspaces', {});

export const SKILL_AREAS = specialEducation('skill_area', 'skillAreas', 'account_tree', {
  parent: { types: ['catalog.domain'], required: true, labelKey: T('fields.domain') },
  children: [{ type: 'catalog.skill_item', labelKey: T('skillItems.title') }],
  childCountKey: T('skillItems.title'),
});

const isQuantity = (attributes: Record<string, unknown>) => attributes['type'] === 'Quantity';

const age = (key: string) =>
  f(key, 'number', { integer: true, min: 0, max: 1200, hintKey: T('skillItems.agesHint') });

export const SKILL_ITEMS = specialEducation('skill_item', 'skillItems', 'checklist', {
  parent: {
    types: ['catalog.skill_area'],
    required: true,
    labelKey: T('skillAreas.singular'),
  },
  fields: [
    oneOf('type', 'skillItemTypes', { required: true, column: true, filter: true }),
    f('discipline', 'reference', {
      targetType: 'catalog.discipline',
      required: true,
      column: true,
      filter: true,
      hintKey: T('skillItems.disciplineHint'),
    }),
    f('unit', 'localizedText', {
      required: true,
      maxLength: 50,
      rows: 1,
      hintKey: T('skillItems.unitHint'),
      visibleWhen: isQuantity,
    }),
    f('target', 'number', { required: true, min: 0, visibleWhen: isQuantity }),
    oneOf('direction', 'directions', { required: true, visibleWhen: isQuantity }),
    age('ageFromMonths'),
    age('ageToMonths'),
  ],
  entryTabs: SkillItemTabs,
});

export const GOALS = specialEducation('goal', 'goals', 'flag', {
  parent: { types: ['catalog.domain'], required: true, labelKey: T('fields.domain') },
  fields: [
    f('subject', 'reference', {
      targetType: 'education.subject',
      required: true,
      column: true,
      filter: true,
      hintKey: T('goals.subjectHint'),
      visibleUnder: (domain) => domain.code === ACADEMIC,
    }),
    f('skillArea', 'reference', {
      targetType: 'catalog.skill_area',
      ofParent: true,
      filter: true,
      hintKey: T('goals.skillAreaHint'),
    }),
    ageRanges({ sectionKey: T('sections.links') }),
  ],
  children: [
    {
      type: 'catalog.objective',
      labelKey: T('objectives.title'),
      links: { key: 'ageRanges', emptyKey: ALL_AGES },
    },
  ],
  childCountKey: T('objectives.title'),
});

const ruleText: DefinitionField['format'] = (rule, t, language) =>
  masteryRuleText(rule as MasteryRule, t, language);

/** The API stores the performance, the first of the three parts of the wording, as the name. */
export const OBJECTIVES = specialEducation('objective', 'objectives', 'track_changes', {
  parent: { types: ['catalog.goal'], required: true, labelKey: T('goals.singular') },
  nameKeys: {
    name: T('fields.performance'),
    ar: T('fields.performanceAr'),
    en: T('fields.performanceEn'),
  },
  noDescription: true,
  fields: [
    f('condition', 'localizedText', {
      required: true,
      bothLanguages: true,
      maxLength: 2000,
      hintKey: T('objectives.conditionHint'),
    }),
    f('criterion', 'localizedText', {
      required: true,
      bothLanguages: true,
      maxLength: 2000,
      hintKey: T('objectives.criterionHint'),
    }),
    oneOf('measurementType', 'measurementTypes', {
      required: true,
      initial: 'Rating',
      column: true,
      filter: true,
      sectionKey: T('sections.defaults'),
    }),
    f('target', 'custom', {
      component: ObjectiveTargetField,
      initial: HIGHEST_RATING,
      format: String,
      emptyKey: T('objectives.ownTarget'),
    }),
    f('masteryRule', 'custom', {
      component: MasteryRuleField,
      format: ruleText,
      hintKey: T('objectives.masteryRuleHint'),
      emptyKey: T('objectives.templateRule'),
    }),
    f('suggestedStrategy', 'reference', {
      targetType: 'catalog.teaching_strategy',
      sectionKey: T('sections.suggestions'),
    }),
    f('suggestedFamilyActivity', 'localizedText', { rows: 3, maxLength: 2000 }),
    links('skillItems', 'catalog.skill_item', {
      required: true,
      sectionKey: T('sections.links'),
      hintKey: T('objectives.skillItemsHint'),
    }),
    ageRanges(),
  ],
});

/**
 * The defaults pre-fill the service in an IEP. A support service given without sessions has none. "Group" only says
 * that it can be given to a group.
 */
export const SERVICES = specialEducation('service', 'services', 'healing', {
  fields: [
    oneOf('mode', 'serviceModes', { required: true, column: true, filter: true }),
    f('sessionMinutes', 'number', {
      min: 5,
      max: 240,
      integer: true,
      column: true,
      columnKey: T('services.minutesColumn'),
      hintKey: T('services.sessionMinutesHint'),
    }),
    f('sessionsPerWeek', 'number', {
      min: 1,
      max: 50,
      integer: true,
      column: true,
      columnKey: T('services.perWeekColumn'),
      hintKey: T('services.sessionsPerWeekHint'),
    }),
    links('planTypes', 'catalog.plan_type', { sectionKey: T('sections.links') }),
    links('assistiveTools', 'catalog.assistive_tool'),
    ageRanges(),
  ],
});

export const ACCOMMODATIONS = specialEducation('accommodation', 'accommodations', 'tune', {
  fields: [
    oneOf('type', 'accommodationTypes', { required: true, column: true, filter: true }),
    ageRanges({ sectionKey: T('sections.links') }),
  ],
});

/** Standardised tests. Their scores are evidence only, so a tool has no skill items. */
export const TOOLS = specialEducation('tool', 'assessmentTools', 'quiz', {
  fields: [
    f('discipline', 'reference', {
      targetType: 'catalog.discipline',
      required: true,
      column: true,
      filter: true,
      hintKey: T('assessmentTools.disciplineHint'),
    }),
  ],
});

/** The one form without a discipline. It is for everyone, so the API never lets it have any of the three links. */
const isSharedDefault = (form: { attributes?: Record<string, unknown> | null }) =>
  !form.attributes?.['discipline'];

export const SESSION_FORMS = specialEducation('session_form', 'sessionForms', 'dynamic_form', {
  neverDeleted: isSharedDefault,
  records: [STANDARD_SET_ENTRY, SESSION_FORM_VERSION],
  entryTabs: SessionFormVersions,
  marks: SessionFormsApi,
  fields: [
    f('discipline', 'reference', {
      targetType: 'catalog.discipline',
      required: true,
      column: true,
      filter: true,
      hiddenFor: isSharedDefault,
      emptyKey: T('sessionForms.sharedDefault'),
    }),
    f('category', 'reference', {
      labelKey: T('medicalCategories.singular'),
      targetType: 'catalog.medical_category',
      column: true,
      filter: true,
      hintKey: T('sessionForms.linkHint'),
      visibleWhen: (a) => !a['diagnosis'],
      hiddenFor: isSharedDefault,
    }),
    f('diagnosis', 'reference', {
      targetType: 'catalog.medical_diagnosis',
      column: true,
      filter: true,
      hintKey: T('sessionForms.linkHint'),
      visibleWhen: (a) => !a['category'],
      hiddenFor: isSharedDefault,
    }),
    f('questions', 'custom', {
      component: SessionQuestionsField,
      view: SessionQuestionsView,
      format: questionsText,
      initial: [],
      emptyKey: T('sessionForms.noQuestions'),
      onOverview: false,
      hintKey: T('sessionForms.questionsHint'),
    }),
    f('requiredAttachments', 'custom', {
      component: SessionAttachmentsField,
      view: SessionAttachmentsView,
      format: attachmentsText,
      initial: [],
      emptyKey: T('sessionForms.noAttachments'),
      onOverview: false,
      hintKey: T('sessionForms.attachmentsHint'),
    }),
    ageRanges({ sectionKey: T('sections.links'), hiddenFor: isSharedDefault }),
  ],
});

const ageRangesPage = () =>
  import('../feature-age-ranges/age-ranges-page').then((c) => c.AgeRangesPage);
const ageRangePage = () =>
  import('../feature-age-ranges/age-range-page').then((c) => c.AgeRangePage);
const months = (key: string) =>
  f(key, 'number', {
    required: true,
    integer: true,
    min: 0,
    max: 1200,
    hintKey: T(`ageRanges.${key}Hint`),
  });

/** Cards from the youngest range. The page of a range is its form too, and shows what is linked to it. */
export const AGE_RANGES = specialEducation('age_range', 'ageRanges', 'straighten', {
  noDescription: true,
  fields: [months('startMonths'), months('endMonths')],
  records: [STANDARD_SET_ENTRY, DEFAULT_TEMPLATE],
  pages: { list: ageRangesPage, form: ageRangePage, details: ageRangePage },
});

const iepTemplatesPage = () =>
  import('../feature-iep-templates/iep-templates-page').then((c) => c.IepTemplatesPage);
const iepTemplatePage = () =>
  import('../feature-iep-templates/iep-template-page').then((c) => c.IepTemplatePage);
const days = (key: string) => f(key, 'number', { required: true, integer: true, min: 0, max: 365 });
/** A rule that is off without its number. */
const rule = (key: string, max: number) =>
  f(key, 'number', { integer: true, min: 1, max, emptyKey: T('iepTemplates.off') });
const section = (key: string) => oneOf(key, 'sectionStates', { required: true });

/** The settings a new IEP starts with, never its content. Cards, and a page that is its form too. */
export const IEP_TEMPLATES = specialEducation('iep_template', 'iepTemplates', 'edit_document', {
  noDescription: true,
  alwaysActive: isStandardTemplate,
  neverDeleted: isStandardTemplate,
  fields: [
    oneOf('length', 'templateLengths', { required: true }),
    f('lengthMonths', 'number', {
      required: true,
      integer: true,
      min: 1,
      max: 60,
      visibleWhen: (a) => a['length'] === 'Months',
    }),
    days('noticeDays'),
    days('graceDays'),
    section('behaviourPlan'),
    section('transitionPlan'),
    section('familyRole'),
    section('consultation'),
    rule('sessionsWithoutImprovement', 100),
    rule('daysWithoutSession', 365),
    rule('followUpCheckDays', 365),
    f('masteryRule', 'custom', {
      required: true,
      component: MasteryRuleField,
      format: ruleText,
    }),
    f('guardianSees', 'enumSet', {
      options: V.guardianParts,
      optionsKey: T('values.guardianParts'),
    }),
    f('whenToUse', 'localizedText', { maxLength: 500, rows: 3 }),
    ageRanges(),
  ],
  pages: { list: iepTemplatesPage, form: iepTemplatePage, details: iepTemplatePage },
});

/** Its items are saved with it, so it has its own form. Each is an ordinary skill item, put in a section. */
export const CHECKLISTS = specialEducation('checklist', 'checklists', 'fact_check', {
  fields: [
    f('discipline', 'reference', {
      targetType: 'catalog.discipline',
      required: true,
      column: true,
      filter: true,
    }),
    f('masteryRule', 'custom', {
      required: true,
      column: true,
      format: ruleText,
    }),
    ageRanges(),
  ],
  records: [STANDARD_SET_ENTRY, CHECKLIST_VERSION],
  moreActions: {
    list: { labelKey: T('checklists.load.action'), icon: 'upload_file', route: 'load' },
    details: { labelKey: T('checklists.load.versionAction'), icon: 'upload_file', route: 'load' },
  },
  pages: {
    form: () =>
      import('../feature-checklists/checklist-form-page').then((c) => c.ChecklistFormPage),
  },
  entryTabs: ChecklistTabs,
});

/** Only for the history: the meanings have their own page, and the scale has no missing part, so no states. */
export const RATING_MEANINGS = specialEducation(
  'rating_meaning',
  'ratingMeanings',
  'format_list_numbered',
  { deletable: false, fields: [f('from', 'number'), f('to', 'number')] },
);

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

/** Skill areas and goals sit under the domains, so the special education catalog's maintainer keeps them. */
export const DOMAINS = specialEducation('domain', 'domains', 'psychology', {
  ordered: true,
  fields: [f('scope', 'localizedText', { rows: 3 })],
  children: [
    { type: 'catalog.skill_area', labelKey: T('skillAreas.title') },
    { type: 'catalog.goal', labelKey: T('goals.title') },
    {
      type: 'catalog.skill_category',
      labelKey: T('skillCategories.title'),
      manage: P.developmentManage,
      ordered: true,
    },
    {
      type: 'catalog.developmental_level',
      labelKey: T('developmentalLevels.title'),
      manage: P.developmentManage,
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
        onForm: false,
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
    links('interventions', 'catalog.service'),
    links('strategies', 'catalog.teaching_strategy'),
    links('assistiveTools', 'catalog.assistive_tool'),
  ],
});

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
    links('interventionTypes', 'catalog.service'),
    links('planTypes', 'catalog.plan_type'),
  ],
});
