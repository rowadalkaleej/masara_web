import { Signal, Type } from '@angular/core';
import { Routes } from '@angular/router';
import { permissionGuard, titleOf } from '@core';
import type { Observable } from 'rxjs';
import { unsavedChangesGuard } from '../guards/unsaved-changes.guard';
import type { AuditChange } from '../ui/audit-table/audit-table';
import { DefinitionDetails, DefinitionSummary } from './definition.models';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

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
  /** `localizedText`: written in Arabic and in English. Without it one language is enough. */
  bothLanguages?: boolean;
  /** `enum`, `reference` and `custom`: the value a new entry starts with. */
  initial?: unknown;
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
  /** A `custom` field's value as text: in the history, and on the details page when it has no `view`. */
  format?: (value: unknown, translate: Translate, language: string) => string;
  /** Shown in the list and on the details page when there is no value: what applies then (translation key). */
  emptyKey?: string;
  /** Shown only when the condition holds for the current attribute values. */
  visibleWhen?: (attributes: Record<string, unknown>) => boolean;
  /** Shown only under a parent the condition holds for. */
  visibleUnder?: (parent: DefinitionSummary) => boolean;
  /** `reference`: only children of the entry's own parent are offered (a skill area of the goal's domain). */
  ofParent?: boolean;
  /** An entry that can never have this field. Its form does not ask for it, and shows the `emptyKey` instead. */
  hiddenFor?: (entry: DefinitionDetails) => boolean;
  /** Shown in the list as a column. */
  column?: boolean;
  /** Translation key of the column's header, where the label is too long for one. */
  columnKey?: string;
  /** Offered as a list filter (the API filters this attribute). */
  filter?: boolean;
  /** Form section heading (translation key) that starts before this field. */
  sectionKey?: string;
  /**
   * False when the form neither asks for it nor sends it: the API sets the attribute, or the tabs of the entry's
   * page (`entryTabs`) keep the links, which its overview then leaves out. The history still names it.
   */
  onForm?: false;
  /** False when a tab of the entry's page (`entryTabs`) shows it, and its overview does not. */
  onOverview?: false;
}

/**
 * Tabs of a details page that are only known once the entry is read. The page makes one instance for itself and
 * gives it to the tabs' component.
 */
export interface DefinitionEntryTabs {
  readonly tabs: Signal<readonly { key: string; labelKey: string; count?: number }[]>;
  /** The content of every tab: a component with input `tab`, the tab's key. */
  readonly component: Type<unknown>;
  /** What stands above all the tabs, without inputs. */
  readonly header?: Type<unknown>;
  /** Grows with every change made on the tabs or above them, for the page to read the entry again. */
  readonly changes: Signal<number>;
  read(type: string, id: string): void;
  /** The entry, each time the page has read it, for tabs that show more of it. */
  show?(entry: DefinitionDetails): void;
}

/** What a list says beside the names of some entries, where the entries themselves do not tell it. */
export interface DefinitionMarks {
  /** The translation keys of the marks, by the id of the entry. None when they cannot be read: the list is still of use. */
  marks(): Observable<ReadonlyMap<string, string>>;
}

/** What the API may find missing on an entry, shown on its page as a warning. */
export interface DefinitionWarnings {
  /** Translation prefix of the texts: `${i18n}.${code}`. */
  i18n: string;
  /** By code, the new entry that adds what is missing: its type, and its field that names this entry. */
  fixes?: Readonly<Record<string, { type: string; field: string; labelKey: string }>>;
}

/** What a history has to put a change in words. */
export interface HistoryWords {
  t: Translate;
  language: string;
  /** The name behind the id of a definition, once it is looked up. */
  nameOf(id: string): string;
  date(value: string): string;
}

/** A column of the audit told in words of its own. */
export interface HistoryColumn {
  /** The definitions its words name, by type. */
  names?: { type: string; ids(from: unknown, to: unknown): readonly string[] };
  describe(from: unknown, to: unknown, words: HistoryWords): AuditChange[];
}

/**
 * A record the module keeps about an entry in a table of its own (its place in a set, its versions). It is audited
 * under a key that starts with the entry's id, and is part of the entry's history.
 */
export interface DefinitionRecord {
  /** Its entity name in the audit. */
  entity: string;
  /** Columns that tell a reader nothing: who and when, which the row has already, and the entry itself. */
  hidden: readonly string[];
  columns?: Readonly<Record<string, HistoryColumn>>;
}

/** A child type listed on the details page. */
export interface DefinitionChildren {
  type: string;
  labelKey: string;
  /** The permission to add and order these children, where it is not the parent's own. */
  manage?: string;
  ordered?: boolean;
  /** A link set shown with each child, and what is shown for a child without any (translation key). */
  links?: { key: string; emptyKey: string };
}

/** A page that adds or changes an entry in another way than the form. */
export interface DefinitionAction {
  labelKey: string;
  icon: string;
  /** Relative to the list, or to the entry's page. */
  route: string;
}

export interface DefinitionScreenConfig {
  /** The API's type key, e.g. `education.subject`. */
  type: string;
  /** Translation prefix of the screens: `<i18n>.title`, `.subtitle`, `.singular`, `.new`. */
  i18n: string;
  icon: string;
  /** `delete` when not everyone who may manage an entry may delete it. */
  permissions: { view: string; manage: string; review?: string; delete?: string };
  /** False when entries of this type are never deleted. */
  deletable?: boolean;
  /**
   * Only seeded and loaded entries wait for a review, and nothing waits for it: an unreviewed entry is called
   * "not reviewed" instead of "needs review".
   */
  reviewsImportsOnly?: boolean;
  /** Siblings are ordered by hand (sequence). */
  ordered?: boolean;
  /** Content changes create numbered revisions with a change note. */
  revisioned?: boolean;
  /** Parent: allowed types (the first is offered by default), whether one is required. */
  parent?: { types: readonly string[]; required: boolean; labelKey: string };
  fields: readonly DefinitionField[];
  /** What the name is called when it is more than a name: the column, and its field in each language. */
  nameKeys?: { name: string; ar: string; en: string };
  /** The form does not ask for a description. One that is there is kept. */
  noDescription?: boolean;
  /** Child types listed on the details page (a domain's categories and levels, a stage's grades). */
  children?: readonly DefinitionChildren[];
  /** Further tabs of the details page. */
  entryTabs?: Type<DefinitionEntryTabs>;
  /** Marks beside the names in the list: a service provided in root, asked once for all the entries. */
  marks?: Type<DefinitionMarks>;
  warnings?: DefinitionWarnings;
  /** A note shown on the list and form (translation key). */
  noteKey?: string;
  /** Show the children count column with this header key. */
  childCountKey?: string;
  /** An entry the API never lets go inactive: neither its row nor its page offers it. */
  alwaysActive?: (entry: { code: string }) => boolean;
  /** An entry the API never deletes, used or not. */
  neverDeleted?: (entry: { code: string; attributes?: Record<string, unknown> | null }) => boolean;
  /** Shown beside "new" on the list and beside "edit" on the entry's page, to those who may manage. */
  moreActions?: Partial<Record<'list' | 'details', DefinitionAction>>;
  /** What the module keeps about an entry outside it, for the history. */
  records?: readonly DefinitionRecord[];
  /** Own pages in place of the shared ones. */
  pages?: Partial<Record<'list' | 'form' | 'details', () => Promise<Type<unknown>>>>;
}

/** Whether these screens let the user delete this entry. The API still refuses one that is in use. */
export function mayDelete(
  config: DefinitionScreenConfig,
  entry: { code: string; attributes?: Record<string, unknown> | null },
  hasPermission: (permission: string) => boolean,
): boolean {
  return (
    config.deletable !== false &&
    hasPermission(config.permissions.delete ?? config.permissions.manage) &&
    !config.neverDeleted?.(entry)
  );
}

/** Whether the type's screens show the review badge. */
export function showsReview(config: DefinitionScreenConfig): boolean {
  return !!config.permissions.review;
}

/** The labels of an entry's name: the column, and its field in each language. */
export function nameKeys(config: DefinitionScreenConfig): { name: string; ar: string; en: string } {
  return (
    config.nameKeys ?? {
      name: 'definitions.fields.name',
      ar: 'definitions.fields.nameAr',
      en: 'definitions.fields.nameEn',
    }
  );
}

/** The badge of an unreviewed entry: a call to act, or a plain mark that blocks nothing. */
export function unreviewedKey(config: DefinitionScreenConfig): string {
  return config.reviewsImportsOnly
    ? 'definitions.review.notReviewed'
    : 'definitions.review.needsReview';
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

/** A page of the config's own may be where the entry is edited, so leaving it asks too. */
const guardOf = (own: unknown) => (own ? { canDeactivate: [unsavedChangesGuard] } : {});

/** The list, create, details and edit routes of a config-driven definition type. */
export function definitionRoutes(config: DefinitionScreenConfig): Routes {
  const { list = listPage, form = formPage, details = detailsPage } = config.pages ?? {};
  const formRoute = {
    canMatch: [permissionGuard(config.permissions.manage)],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: form,
    data: { config },
  };
  return [
    {
      path: '',
      canMatch: [permissionGuard(config.permissions.view)],
      data: { config },
      children: [
        {
          path: '',
          pathMatch: 'full',
          title: `${config.i18n}.title`,
          ...guardOf(config.pages?.list),
          loadComponent: list,
          data: { config },
        },
        {
          path: 'new',
          title: titleOf('definitions.form.create', `${config.i18n}.singular`),
          ...formRoute,
        },
        {
          path: ':id/edit',
          title: titleOf('definitions.form.edit', `${config.i18n}.singular`),
          ...formRoute,
        },
        {
          path: ':id',
          title: `${config.i18n}.singular`,
          ...guardOf(config.pages?.details),
          loadComponent: details,
          data: { config },
        },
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
  // An answer without a code of its own, such as a refusal that is no problem document.
  if (parts.length === 1) return 'errors.unexpected';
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
  'education.terms.in_use',
  'students.erasure_requests.not_found',
  'students.erasure_holds.not_found',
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
