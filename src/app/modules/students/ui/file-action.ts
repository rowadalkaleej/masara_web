/** Something that can be done from the title bar of the student file: it leads to a page or does something here. */
export interface FileAction {
  key: string;
  /** Translation key of its name. */
  labelKey: string;
  icon: string;
  link?: string;
  queryParams?: Record<string, string>;
  run?: () => void;
}
