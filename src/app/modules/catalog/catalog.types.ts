import { DefinitionTypeInfo } from '@core';

/** The Catalog's definition types for pickers in any module. Loaded eagerly by app.config.ts. */
export const CATALOG_DEFINITION_TYPES: DefinitionTypeInfo[] = (
  [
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
    ['support_level', 'support-levels'],
    ['specialization', 'specializations'],
    ['domain', 'domains'],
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
  ] as [key: string, segment: string, tree?: boolean][]
).map(([key, segment, tree]) => ({
  type: `catalog.${key}`,
  api: `/catalog/${segment}`,
  route: `/catalog/${segment}`,
  labelKey: `definitions.types.catalog_${key}`,
  tree,
}));
