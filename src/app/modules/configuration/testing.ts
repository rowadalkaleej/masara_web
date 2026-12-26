import { SettingRow } from './data-access/models';

/**
 * A setting as the API returns it. Two specs need it, so neither holds it: when a spec imports another one and runs
 * first in a worker, that worker has already loaded the other one and finds no tests in it.
 */
export function row(overrides: Partial<SettingRow> = {}): SettingRow {
  return {
    key: 'localization.defaultLanguage',
    category: 'localization',
    valueType: 'language',
    constraints: {
      min: null,
      max: null,
      allowedValues: ['ar', 'en'],
      maxLength: null,
      isRequired: true,
    },
    value: 'ar',
    source: 'global',
    inheritedValue: 'ar',
    inheritedFrom: 'global',
    isOverridden: false,
    canEdit: true,
    readOnlyReason: null,
    isSensitive: false,
    ignoredOverride: false,
    version: 0,
    ...overrides,
  };
}
