import { apiErrorKey, localName } from '@shared';
import { EntryName, LocalizedText } from '../data-access/catalog.api';
import {
  ChecklistFileColumn,
  ChecklistFileProblem,
  ChecklistFileRow,
  ChecklistLoadPreview,
} from '../data-access/checklists.api';

/** A message as a translation key with what it interpolates. */
export interface Message {
  key: string;
  args?: Record<string, unknown>;
}

/** The columns of the preview. A text in two languages has one. */
export const TABLE_COLUMNS = [
  'section',
  'ageRange',
  'item',
  'skillArea',
  'goal',
  'strategy',
  'homeActivity',
] as const;
export type TableColumn = (typeof TABLE_COLUMNS)[number];

export interface Cell {
  column: TableColumn;
  texts: { text: string; lang: 'ar' | 'en' | null }[];
  /** Shown as it was written, because nothing in the catalog matches it. */
  asWritten: boolean;
  errors: Message[];
}

export interface Row {
  row: number;
  /** About the row as a whole. */
  errors: Message[];
  cells: Cell[];
  invalid: boolean;
}

export interface Problem extends Message {
  row: number | null;
  /** Translation key of the column, as the template names it. */
  columnKey: string | null;
  /** Its row is in the preview. */
  shown: boolean;
}

/** The same notice about the same column, with the rows it is about: "2–4, 7". */
export interface Notice extends Message {
  columnKey: string | null;
  rows: string;
}

const MAX_NAME = 200;
const MAX_ACTIVITY = 2000;

export const columnKey = (column: ChecklistFileColumn | null) =>
  column && `catalog.checklists.load.columns.${column}`;

const tableColumn = (column: ChecklistFileColumn) => column.replace(/(Ar|En)$/, '') as TableColumn;

/** What a problem says. A code the forms use too may need words of its own about a file. */
export function messageOf({ code, column }: ChecklistFileProblem): Message {
  if (code === 'catalog.skill_items.name_taken') {
    return { key: 'catalog.errors.checklist_file.item_exists' };
  }
  if (code === 'validation.out_of_range' && column === 'ageRange') {
    return { key: 'catalog.errors.checklist_file.ages_out_of_range' };
  }
  if (code === 'validation.too_long') {
    const max = column?.startsWith('homeActivity') ? MAX_ACTIVITY : MAX_NAME;
    return { key: 'validation.max_length', args: { max } };
  }
  return { key: apiErrorKey(code) };
}

/** The errors in the order of the sheet. Those about the file come first, as the API sorts them. */
export function problemsOf({ rows, errors }: ChecklistLoadPreview): Problem[] {
  const shown = new Set(rows.map((r) => r.row));
  return errors.map((e) => ({
    ...messageOf(e),
    row: e.row,
    columnKey: columnKey(e.column),
    shown: e.row !== null && shown.has(e.row),
  }));
}

export function noticesOf({ notices }: ChecklistLoadPreview): Notice[] {
  const groups = new Map<string, { first: ChecklistFileProblem; rows: number[] }>();
  for (const notice of notices) {
    const key = `${notice.code} ${notice.column}`;
    const group = groups.get(key) ?? { first: notice, rows: [] };
    if (notice.row !== null) group.rows.push(notice.row);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ first, rows }) => ({
    ...messageOf(first),
    columnKey: columnKey(first.column),
    rows: ranges(rows),
  }));
}

/** Ascending row numbers in short: 2, 3, 4 and 7 are "2–4, 7". */
export function ranges(rows: readonly number[]): string {
  const spans: [number, number][] = [];
  for (const row of rows) {
    const last = spans.at(-1);
    if (last && row <= last[1] + 1) last[1] = row;
    else spans.push([row, row]);
  }
  return spans.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(', ');
}

/** The rows as they are shown in this language, each error in the cell it is about. */
export function rowsOf(preview: ChecklistLoadPreview, lang: string): Row[] {
  const errors = new Map<number, ChecklistFileProblem[]>();
  for (const error of preview.errors) {
    if (error.row === null) continue;
    const ofRow = errors.get(error.row);
    if (ofRow) ofRow.push(error);
    else errors.set(error.row, [error]);
  }
  return preview.rows.map((row) => {
    const own = errors.get(row.row) ?? [];
    return {
      row: row.row,
      errors: own.filter((e) => !e.column).map(messageOf),
      cells: TABLE_COLUMNS.map((column) => ({
        column,
        ...contentOf(row, column, lang),
        errors: own.filter((e) => e.column && tableColumn(e.column) === column).map(messageOf),
      })),
      invalid: own.length > 0,
    };
  });
}

function contentOf(
  row: ChecklistFileRow,
  column: TableColumn,
  lang: string,
): Pick<Cell, 'texts' | 'asWritten'> {
  switch (column) {
    case 'ageRange': {
      const { ageFromMonths: from, ageToMonths: to } = row;
      return written(from === null || to === null ? null : `${from}–${to}`, row.ageRangeText);
    }
    case 'skillArea':
      return written(nameOf(row.skillArea, lang), row.skillAreaText);
    case 'strategy':
      return written(nameOf(row.strategy, lang), row.strategyText);
    default:
      return { texts: inBoth(row[column]), asWritten: false };
  }
}

const nameOf = (entry: EntryName | null, lang: string) =>
  entry && localName(lang, entry.nameAr, entry.nameEn);

/** What it was understood as or, when it was not, what was written. */
function written(
  understood: string | null,
  text: string | null,
): Pick<Cell, 'texts' | 'asWritten'> {
  const shown = understood ?? text;
  return {
    texts: shown ? [{ text: shown, lang: null }] : [],
    asWritten: !understood && !!text,
  };
}

/** Both languages, or one when the other says the same. */
function inBoth(text: LocalizedText | null): Cell['texts'] {
  const texts: Cell['texts'] = [];
  if (text?.ar) texts.push({ text: text.ar, lang: 'ar' });
  if (text?.en && text.en !== text.ar) texts.push({ text: text.en, lang: 'en' });
  return texts;
}
