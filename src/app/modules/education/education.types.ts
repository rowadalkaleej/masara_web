import { DefinitionTypeInfo } from '@core';

/** The Education module's definition types for pickers in any module. Loaded eagerly by app.config.ts. */
export const EDUCATION_DEFINITION_TYPES: DefinitionTypeInfo[] = (
  [
    ['stage', 'stages'],
    ['grade', 'grades'],
    ['subject', 'subjects'],
    ['program', 'programs'],
    ['facility_type', 'facility-types'],
    ['group_type', 'group-types'],
  ] as const
).map(([key, segment]) => ({
  type: `education.${key}`,
  api: `/education/${segment}`,
  route: `/education/${segment}`,
  labelKey: `definitions.types.education_${key}`,
}));
