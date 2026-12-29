import { DefinitionTypeInfo } from '@core';

type List = [key: string, segment: string, tree?: boolean];

/** The special education catalog. The Head Supervisor marks its seeded and loaded entries as reviewed. */
const SPECIAL_EDUCATION: List[] = [
  ['medical_category', 'medical-categories'],
  ['medical_diagnosis', 'medical-diagnoses'],
  ['discipline', 'disciplines'],
  ['skill_area', 'skill-areas'],
  ['skill_item', 'skill-items'],
  ['rating_meaning', 'rating-meanings'],
  ['goal', 'goals'],
  ['objective', 'objectives'],
  ['service', 'services'],
  ['accommodation', 'accommodations'],
  ['tool', 'tools'],
  ['session_form', 'session-forms'],
  ['checklist', 'checklists'],
  ['age_range', 'age-ranges'],
  ['iep_template', 'iep-templates'],
  ['domain', 'domains'],
];

/** The lists that administrators maintain too. */
const OTHERS: List[] = [
  ['support_level', 'support-levels'],
  ['specialization', 'specializations'],
  ['skill_category', 'skill-categories', true],
  ['developmental_level', 'developmental-levels'],
  ['evaluation_scale', 'evaluation-scales'],
  ['measurement_method', 'measurement-methods'],
  ['skill', 'skills'],
  ['assessment_type', 'assessment-types'],
  ['plan_type', 'plan-types'],
  ['teaching_strategy', 'teaching-strategies'],
  ['assistive_tool_category', 'assistive-tool-categories'],
  ['assistive_tool', 'assistive-tools'],
];

/** The Catalog's definition types for pickers in any module. Loaded eagerly by app.config.ts. */
export const CATALOG_DEFINITION_TYPES: DefinitionTypeInfo[] = [...SPECIAL_EDUCATION, ...OTHERS].map(
  ([key, segment, tree]) => ({
    type: `catalog.${key}`,
    api: `/catalog/${segment}`,
    route: `/catalog/${segment}`,
    labelKey: `definitions.types.catalog_${key}`,
    tree,
  }),
);

/** The address in the API of each list whose entries wait for a review, as the first page of the catalog counts them. The rating meanings have a page of their own. */
export const REVIEWED_LISTS: readonly string[] = SPECIAL_EDUCATION.filter(
  ([key]) => key !== 'rating_meaning',
).map(([, segment]) => `/catalog/${segment}`);
