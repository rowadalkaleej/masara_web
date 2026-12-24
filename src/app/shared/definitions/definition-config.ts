import { Type } from '@angular/core';
import { Routes } from '@angular/router';
import { permissionGuard } from '@core';

export type DefinitionFieldKind =
  | 'text'
  | 'localizedText'
  | 'number'
  | 'enum'
  | 'enumSet'
  | 'boolean'
  | 'duration'
  | 'reference'
  | 'links'
  | 'custom';

/**
 * One attribute or link set on a definition form. Attributes are stored under `attributes.<key>`, link sets
 * under `links.<key>`; `reference` and `links` pick definitions of `targetType`.
 */
export interface DefinitionField {
  key: string;
  kind: DefinitionFieldKind;
  /** Translation key of the label. */
  labelKey: string;
  hintKey?: string;
  required?: boolean;
  /** `enum`, `enumSet` and `duration` units: the allowed values. */
  options?: readonly string[];
  /** Translation prefix of the values: `${optionsKey}.${value}`. */
  optionsKey?: string;
  targetType?: string;
  min?: number;
  max?: number;
  /** Whole numbers only. */
  integer?: boolean;
  maxLength?: number;
  rows?: number;
  /** `text`: a code or other Latin value, written left to right in both languages. */
  ltr?: boolean;
  /** The editor of a `custom` field: a component with inputs `control`, `field` and `form`. */
  component?: Type<unknown>;
  /** The read view of a `custom` field on the details page: a component with input `value`. */
  view?: Type<unknown>;
  /** Shown only when the condition holds for the current attribute values. */
  visibleWhen?: (attributes: Record<string, unknown>) => boolean;
  /** Shown in the list as a column. */
  column?: boolean;
  /** Offered as a list filter (the API filters this attribute). */
  filter?: boolean;
  /** Form section heading (translation key) that starts before this field. */
  sectionKey?: string;
}

export interface DefinitionScreenConfig {
  /** The API's type key, e.g. `education.subject`. */
  type: string;
  /** Translation prefix of the screens: `<i18n>.title`, `.subtitle`, `.singular`, `.new`. */
  i18n: string;
  icon: string;
  permissions: { view: string; manage: string; review?: string };
  /** False when the API has no activate, deactivate and delete for this type: none of them is offered. */
  lifecycleActions?: boolean;
  /**
   * Show the reviewed or "not reviewed" badge without the review filter and action, for a type whose API has
   * neither. A type with `permissions.review` always shows its badge.
   */
  reviewBadge?: boolean;
  /** Siblings are ordered by hand (sequence). */
  ordered?: boolean;
  /** Content changes create numbered revisions with a change note. */
  revisioned?: boolean;
  /** Parent: allowed types (the first is offered by default), whether one is required. */
  parent?: { types: readonly string[]; required: boolean; labelKey: string };
  fields: readonly DefinitionField[];
  /** Child types listed on the details page (a domain's categories and levels, a stage's grades). */
  children?: readonly { type: string; labelKey: string; ordered?: boolean }[];
  /** A note shown on the list and form (translation key). */
  noteKey?: string;
  /** Show the children count column with this header key. */
  childCountKey?: string;
}

/** Whether the type's screens show the review badge. */
export function showsReview(config: DefinitionScreenConfig): boolean {
  return !!config.permissions.review || !!config.reviewBadge;
}

/** The badge of an unreviewed entry: a call to act where it can be reviewed, else a plain state. */
export function unreviewedKey(config: DefinitionScreenConfig): string {
  return config.permissions.review
    ? 'definitions.review.needsReview'
    : 'definitions.review.notReviewed';
}

const listPage = () =>
  import('../ui/definitions/definition-list-page').then((c) => c.DefinitionListPage);
const formPage = () =>
  import('../ui/definitions/definition-form-page').then((c) => c.DefinitionFormPage);
const detailsPage = () =>
  import('../ui/definitions/definition-details-page').then((c) => c.DefinitionDetailsPage);

/** Lazy loaders for module shells, so routes never pull the whole '@shared' barrel into a dynamic import. */
export const loadModuleLayout = () =>
  import('../ui/module-layout/module-layout').then((c) => c.ModuleLayout);
export const loadDefinitionOverview = () =>
  import('../ui/definitions/definition-overview').then((c) => c.DefinitionOverview);
export const loadModuleHistory = () =>
  import('../ui/definitions/module-history').then((c) => c.ModuleHistory);

/** The list, create, details and edit routes of a config-driven definition type. */
export function definitionRoutes(config: DefinitionScreenConfig): Routes {
  return [
    {
      path: '',
      canMatch: [permissionGuard(config.permissions.view)],
      data: { config },
      children: [
        { path: '', pathMatch: 'full', loadComponent: listPage, data: { config } },
        {
          path: 'new',
          canMatch: [permissionGuard(config.permissions.manage)],
          loadComponent: formPage,
          data: { config },
        },
        {
          path: ':id/edit',
          canMatch: [permissionGuard(config.permissions.manage)],
          loadComponent: formPage,
          data: { config },
        },
        { path: ':id', loadComponent: detailsPage, data: { config } },
      ],
    },
  ];
}

/**
 * The translation key of an API error code. Validation codes are root keys; the definition engine's own
 * codes (`<module>.<type>.code_taken`) share generic messages; other module codes live in the module's
 * scope under `errors`.
 */
export function apiErrorKey(code: string): string {
  if (code.startsWith('validation.') || code.startsWith('common.')) {
    return code.startsWith('common.') ? `definitions.errors.${code.slice(7)}` : code;
  }
  const parts = code.split('.');
  const last = parts[parts.length - 1];
  if (ENGINE_CODES.has(last) && parts.length === 3 && !MODULE_SPECIFIC.has(code)) {
    return `definitions.errors.${last}`;
  }
  return `${parts[0]}.errors.${parts.slice(1).join('.')}`;
}

const ENGINE_CODES = new Set([
  'code_immutable',
  'code_invalid',
  'code_taken',
  'depth_exceeded',
  'in_use',
  'link_inactive',
  'link_self',
  'name_taken',
  'not_found',
  'not_ordered',
  'not_reviewable',
  'parent_inactive',
  'parent_invalid',
  'revision_not_found',
  'sequence_invalid',
]);

/** Codes that end like an engine code but have their own message. */
const MODULE_SPECIFIC = new Set([
  'catalog.skill_categories.in_use',
  'education.groups.code_invalid',
  'education.groups.code_taken',
  'education.groups.name_taken',
  'education.terms.name_taken',
  'education.academic_years.name_taken',
  'education.grades.in_use',
]);

/**
 * The translation key for an error shown next to a form or action, or null when the error interceptor has
 * already told the user (generic 403, unavailable, stale version).
 */
export function inlineApiErrorKey(error: { status: number; code: string }): string | null {
  if (
    error.status === 0 ||
    error.status >= 500 ||
    error.status === 403 ||
    error.code === 'common.concurrency_conflict'
  ) {
    return null;
  }
  return apiErrorKey(error.code);
}
