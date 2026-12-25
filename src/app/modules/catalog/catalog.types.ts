import { DefinitionTypeInfo } from '@core';

/** The Catalog's definition types for pickers in any module. Loaded eagerly by app.config.ts. */
export const CATALOG_DEFINITION_TYPES: DefinitionTypeInfo[] = (
  [
    ['medical_category', 'medical-categories', false],
    ['medical_diagnosis', 'medical-diagnoses', false],
    ['discipline', 'disciplines', false],
    ['skill_area', 'skill-areas', false],
    ['skill_item', 'skill-items', false],
    ['rating_meaning', 'rating-meanings', false],
    ['goal', 'goals', false],
    ['objective', 'objectives', false],
    ['service', 'services', false],
    ['accommodation', 'accommodations', false],
    ['tool', 'tools', false],
    ['session_form', 'session-forms', false],
    ['checklist', 'checklists', false],
    ['support_level', 'support-levels', false],
    ['specialization', 'specializations', false],
    ['domain', 'domains', false],
    ['skill_category', 'skill-categories', true],
    ['developmental_level', 'developmental-levels', false],
    ['evaluation_scale', 'evaluation-scales', false],
    ['measurement_method', 'measurement-methods', false],
    ['skill', 'skills', false],
    ['assessment_type', 'assessment-types', false],
    ['plan_type', 'plan-types', false],
    ['teaching_strategy', 'teaching-strategies', false],
    ['assistive_tool_category', 'assistive-tool-categories', false],
    ['assistive_tool', 'assistive-tools', false],
  ] as const
).map(([key, segment, tree]) => ({
  type: `catalog.${key}`,
  api: `/catalog/${segment}`,
  route: `/catalog/${segment}`,
  labelKey: `definitions.types.catalog_${key}`,
  tree,
}));
