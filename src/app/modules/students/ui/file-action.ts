interface Named {
  key: string;
  /** Translation key of its name. */
  labelKey: string;
  icon: string;
}

/** Leads to a page. */
export interface LeadingAction extends Named {
  link: string;
  queryParams?: Record<string, string>;
  run?: never;
  submenu?: never;
}

/** Does something here. */
export interface RunningAction extends Named {
  run: () => void;
  link?: never;
  submenu?: never;
}

/** Opens a menu of its own, which the file has: there is one, with the statuses. */
export interface SubmenuAction extends Named {
  submenu: 'statuses';
  link?: never;
  run?: never;
}

/** Something that has a button in the title bar of the student file. */
export type BarAction = LeadingAction | RunningAction;

/** Something that can be done from the menu "More" of the student file. */
export type FileAction = BarAction | SubmenuAction;
