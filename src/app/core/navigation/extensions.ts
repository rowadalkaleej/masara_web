import { InjectionToken, Type } from '@angular/core';

/**
 * A tab another module adds to the student file (diagnosis plan W0), so Students never imports that module.
 * The component is loaded lazily and receives the `studentId` input; it provides its own Transloco scope.
 */
export interface StudentFileTab {
  /** Stable key, used by `?tab=<key>` links (notifications). */
  key: string;
  /** Translation key of the tab label, in the root scope. */
  labelKey: string;
  /** Show the tab when the user holds at least one of these permissions. */
  anyOf: readonly string[];
  /** Loads the tab's component, which takes a required `studentId` input. */
  load: () => Promise<Type<unknown>>;
}

/** Tabs contributed to the student file (registered in app.config.ts, multi). */
export const STUDENT_FILE_TABS = new InjectionToken<readonly (readonly StudentFileTab[])[]>(
  'STUDENT_FILE_TABS',
);

/**
 * A card another module adds to a child's page in the parent area (diagnosis plan W0). The component is loaded
 * lazily and receives the `studentId` input; it decides itself whether it has anything to show.
 */
export interface MyChildCard {
  load: () => Promise<Type<unknown>>;
}

/** Cards contributed to the parent's child page (registered in app.config.ts, multi). */
export const MY_CHILD_CARDS = new InjectionToken<readonly (readonly MyChildCard[])[]>(
  'MY_CHILD_CARDS',
);
