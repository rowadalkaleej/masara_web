import { InjectionToken, Signal, Type } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * A tab another module adds to the student file, so Students never imports that module.
 * The component is loaded lazily and receives the `studentId` input; it provides its own Transloco scope.
 */
export interface StudentFileTab {
  /** Stable key, used by `?tab=<key>` links (notifications). */
  key: string;
  /** Translation key of the tab label, in the root scope. */
  labelKey: string;
  /** Show the tab when the user holds at least one of these permissions in the branch of the student. */
  anyOf: readonly string[];
  /** The module whose texts the tab shows (`public/i18n/<scope>`). They are loaded before it shows. */
  scope: string;
  /** Loads the tab's component, which takes a required `studentId` input. */
  load: () => Promise<Type<unknown>>;
}

/** Tabs contributed to the student file (registered in app.config.ts, multi). */
export const STUDENT_FILE_TABS = new InjectionToken<readonly (readonly StudentFileTab[])[]>(
  'STUDENT_FILE_TABS',
);

/** The student an action was opened for. The dialog receives it as its `MAT_DIALOG_DATA`. */
export interface StudentActionTarget {
  id: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
}

/**
 * A button another module adds to the header of the student file, so Students never imports that module. It opens
 * a lazily loaded dialog, which does the work itself and provides the Transloco scope named here.
 */
export interface StudentAction {
  key: string;
  /** Translation key of the button, in the root scope. */
  labelKey: string;
  icon: string;
  /** Show the button when the user holds at least one of these permissions in the branch of the student. */
  anyOf: readonly string[];
  /** The student statuses the action applies to. */
  statuses: readonly string[];
  /** The module whose texts the dialog shows (`public/i18n/<scope>`). They are loaded before it opens. */
  scope: string;
  load: () => Promise<Type<unknown>>;
}

/** Actions contributed to the student file (registered in app.config.ts, multi). */
export const STUDENT_ACTIONS = new InjectionToken<readonly (readonly StudentAction[])[]>(
  'STUDENT_ACTIONS',
);

/**
 * A link another module adds to the header of the student file, to its own page about the student, so Students never
 * imports that module.
 */
export interface StudentLink {
  key: string;
  /** Translation key of the link, in the root scope. */
  labelKey: string;
  icon: string;
  /** The address of the page. */
  route: (studentId: string) => string;
  /** For a page that takes the student as a query parameter. */
  queryParams?: (studentId: string) => Record<string, string>;
  /**
   * Who may open it for this student (null until known), when no permission says so. Called once, in an injection
   * context.
   */
  visible: (student: Signal<{ id: string; branchId: string } | null>) => Signal<boolean>;
}

/** Links contributed to the student file (registered in app.config.ts, multi). */
export const STUDENT_LINKS = new InjectionToken<readonly (readonly StudentLink[])[]>(
  'STUDENT_LINKS',
);

/**
 * A mark another module adds beside the status on the student file, such as a missing document, so Students never
 * imports that module. It is told, not acted on: the student file does nothing else with it.
 */
export interface StudentMark {
  key: string;
  /** Translation key of the mark, in the root scope. */
  labelKey: string;
  /** Who may know it, as in `StudentLink`. It is not asked for anyone else. */
  visible: StudentLink['visible'];
  /**
   * Whether the student carries it. Called once, in an injection context. When the answer fails, the student file
   * shows without the mark and says nothing, so the request should raise no toast.
   */
  carriedBy: () => (studentId: string) => Observable<boolean>;
}

/** Marks contributed to the student file (registered in app.config.ts, multi). */
export const STUDENT_MARKS = new InjectionToken<readonly (readonly StudentMark[])[]>(
  'STUDENT_MARKS',
);

/**
 * A card another module adds to a child's page in the parent area. The component is loaded
 * lazily and receives the `studentId` input; it decides itself whether it has anything to show.
 * A card with a form has a method `hasUnsavedChanges(): boolean`: while it answers true, the page asks before it is left.
 */
export interface MyChildCard {
  /** The module whose texts the card shows (`public/i18n/<scope>`). They are loaded before it shows. */
  scope: string;
  load: () => Promise<Type<unknown>>;
}

/** The end of a link to the questions of the school on a child's page: `/my-children/:id#questions`. */
export const QUESTIONS_FRAGMENT = 'questions';

/** The end of a link to one objective on the page of its IEP: `/iep/ieps/:id#objective-<id>`. */
export const objectiveFragment = (objectiveId: string): string => `objective-${objectiveId}`;

/** Cards contributed to the parent's child page (registered in app.config.ts, multi). */
export const MY_CHILD_CARDS = new InjectionToken<readonly (readonly MyChildCard[])[]>(
  'MY_CHILD_CARDS',
);
