import { InjectionToken } from '@angular/core';

/**
 * One definition type the screens know: where its API lives, where its screens are and what it is called.
 * Modules contribute theirs through `DEFINITION_TYPES` (registered in app.config.ts), so a picker in one
 * module can offer another module's definitions (a program's Catalog domains) without importing that module.
 */
export interface DefinitionTypeInfo {
  /** The API's type key, e.g. `catalog.skill`. */
  type: string;
  /** API path after `/api/v1`, e.g. `/catalog/skills`. */
  api: string;
  /** The type's list screen, e.g. `/catalog/skills`. */
  route: string;
  /** Translation key of the plural name (root scope, `definitions.types.*`). */
  labelKey: string;
  /** Tree types: pickers show the path. */
  tree?: boolean;
}

export const DEFINITION_TYPES = new InjectionToken<readonly (readonly DefinitionTypeInfo[])[]>(
  'DEFINITION_TYPES',
);
