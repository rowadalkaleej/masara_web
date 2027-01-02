/** Shapes of `/api/v1/configuration`. */

export type SettingCategory =
  | 'general'
  | 'localization'
  | 'branding'
  | 'security'
  | 'notifications'
  | 'academic'
  | 'attendance'
  | 'studentManagement'
  | 'specialEducation'
  | 'documents';

export type SettingLevel = 'global' | 'branch';
export type SettingSource = 'default' | 'global' | 'branch';
export type SettingValueType =
  | 'string'
  | 'text'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'enum'
  | 'time'
  | 'date'
  | 'color'
  | 'url'
  | 'email'
  | 'timeZone'
  | 'language'
  | 'json';
export type ReadOnlyReason = 'notOverridable' | 'restricted' | 'noPermission';

/** A JSON value as stored: a string, number, boolean or null. */
export type SettingValue = string | number | boolean | null;

export interface SettingConstraints {
  min: number | null;
  max: number | null;
  allowedValues: string[] | null;
  maxLength: number | null;
  isRequired: boolean;
}

export interface SettingCategoryItem {
  category: SettingCategory;
  count: number;
}

/** One setting as it applies at the level being viewed (BR-CFG-005, BR-CFG-006). */
export interface SettingRow {
  key: string;
  category: SettingCategory;
  valueType: SettingValueType;
  constraints: SettingConstraints;
  value: SettingValue;
  source: SettingSource;
  inheritedValue: SettingValue;
  inheritedFrom: SettingSource;
  isOverridden: boolean;
  canEdit: boolean;
  readOnlyReason: ReadOnlyReason | null;
  isSensitive: boolean;
  ignoredOverride: boolean;
  /** The If-Match token of this level's own value; 0 when it has none. */
  version: number;
}

export type SettingChangeKind =
  'globalUpdated' | 'overrideSet' | 'overrideUpdated' | 'overrideRemoved';

export interface SettingChange {
  id: string;
  key: string;
  category: SettingCategory | null;
  level: SettingLevel;
  scopeId: string | null;
  branchCode: string | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
  changeType: SettingChangeKind;
  oldValue: SettingValue;
  newValue: SettingValue;
  masked: boolean;
  changedBy: string | null;
  changedByName: string | null;
  changedByNameEn: string | null;
  changedByEmail: string | null;
  changedAt: string;
}

export interface HistoryQuery {
  key?: string | null;
  category?: SettingCategory | null;
  level?: SettingLevel | null;
  branchId?: string | null;
  from?: string | null;
  to?: string | null;
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/** Whether the Guardian portal is closed for every guardian, and who changed that last. */
export interface GuardianPortal {
  isClosed: boolean;
  noteAr: string | null;
  noteEn: string | null;
  changedAt: string | null;
  changedByName: string | null;
  changedByNameEn: string | null;
}

/** Where a settings screen reads and writes: a level, and the branch for branch settings. */
export interface SettingsTarget {
  level: SettingLevel;
  branchId?: string;
}
