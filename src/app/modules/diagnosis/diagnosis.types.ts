import { DefinitionTypeInfo } from '@core';

/**
 * The Diagnosis module's types for pickers in any module: groups and programmes pick diagnosis categories, teachers
 * pick diagnoses (O2, O3). Their `lookup` answers the shared picker. Loaded eagerly by app.config.ts.
 */
export const DIAGNOSIS_DEFINITION_TYPES: DefinitionTypeInfo[] = [
  {
    type: 'diagnosis.category',
    api: '/diagnosis/categories',
    route: '/diagnosis/categories',
    labelKey: 'definitions.types.diagnosis_category',
    tree: true,
  },
  {
    type: 'diagnosis.diagnosis',
    api: '/diagnosis/diagnoses',
    route: '/diagnosis/diagnoses',
    labelKey: 'definitions.types.diagnosis_diagnosis',
  },
];
