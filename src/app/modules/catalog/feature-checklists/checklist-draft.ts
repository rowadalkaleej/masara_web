import { ApiFieldError } from '@core';
import { DefinitionDetails, apiErrorKey } from '@shared';
import { EntryName, LocalizedText } from '../data-access/catalog.api';
import { ChecklistItemInput, ChecklistSection } from '../data-access/checklists.api';

/** The API's limits. The message `catalog.checklists.full` names the first too. */
export const MAX_ITEMS = 500;
const MAX_NAME = 200;
const MAX_UNIT = 50;
const MAX_ACTIVITY = 2000;
const MAX_MONTHS = 1200;

/** A text in both languages as it is typed. */
export interface TextDraft {
  ar: string;
  en: string;
}

/** An item on the form. Its fields are named as the API names them, so that an error finds its field. */
export interface ItemDraft {
  /** Tells it apart on the form, where a new item has no id yet. */
  readonly key: number;
  /** The skill item; null for a new one. */
  readonly id: string | null;
  readonly name: TextDraft;
  readonly type: string;
  readonly unit: TextDraft;
  readonly target: number | null;
  readonly direction: string | null;
  readonly ageFromMonths: number | null;
  readonly ageToMonths: number | null;
  readonly skillArea: EntryName | null;
  readonly goal: TextDraft;
  readonly subject: string | null;
  readonly strategy: string | null;
  readonly homeActivity: TextDraft;
}

export interface SectionDraft {
  readonly key: number;
  readonly name: TextDraft;
  readonly items: readonly ItemDraft[];
}

/** Every change makes new objects for what changed only, so an item that is the same object is unchanged. */
export type Draft = readonly SectionDraft[];

/** What is wrong with the section or the item of this key. */
export interface Problem {
  key: number;
  /** A field of the item. Another name is about the item or the section as a whole. */
  field: string;
  /** Translation key. */
  code: string;
  args?: Record<string, unknown>;
}

/** Whether the item's goal names a subject: it does in the Academic domain only. */
export type NeedsSubject = (item: ItemDraft) => boolean;

let lastKey = 0;
const nextKey = () => ++lastKey;

const toText = (text: LocalizedText | null | undefined): TextDraft => ({
  ar: text?.ar ?? '',
  en: text?.en ?? '',
});

export function newSection(): SectionDraft {
  return { key: nextKey(), name: toText(null), items: [] };
}

export function newItem(from: Partial<ItemDraft> = {}): ItemDraft {
  return {
    id: null,
    name: toText(null),
    type: 'YesNo',
    unit: toText(null),
    target: null,
    direction: null,
    ageFromMonths: null,
    ageToMonths: null,
    skillArea: null,
    goal: toText(null),
    subject: null,
    strategy: null,
    homeActivity: toText(null),
    ...from,
    key: nextKey(),
  };
}

/** A skill item the catalog has already, as an item without a goal. Its parent is the skill area. */
export function fromSkillItem(entry: DefinitionDetails): ItemDraft {
  const a = entry.attributes as {
    type: string;
    unit?: LocalizedText;
    target?: number;
    direction?: string;
    ageFromMonths?: number;
    ageToMonths?: number;
  };
  const area = entry.ancestors.at(-1);
  return newItem({
    id: entry.id,
    name: { ar: entry.nameAr, en: entry.nameEn },
    type: a.type,
    unit: toText(a.unit),
    target: a.target ?? null,
    direction: a.direction ?? null,
    ageFromMonths: a.ageFromMonths ?? null,
    ageToMonths: a.ageToMonths ?? null,
    skillArea: area ? toEntryName(area) : null,
  });
}

export function toEntryName({ id, code, nameAr, nameEn }: EntryName): EntryName {
  return { id, code, nameAr, nameEn };
}

export function toDraft(sections: readonly ChecklistSection[]): Draft {
  return sections.map((section) => ({
    ...newSection(),
    name: toText(section.name),
    items: section.items.map((i) =>
      newItem({
        id: i.id,
        name: toText(i.name),
        type: i.type,
        unit: toText(i.unit),
        target: i.target ?? null,
        direction: i.direction ?? null,
        ageFromMonths: i.ageFromMonths ?? null,
        ageToMonths: i.ageToMonths ?? null,
        skillArea: i.skillArea,
        goal: toText(i.goal),
        subject: i.subject ?? null,
        strategy: i.strategy?.id ?? null,
        homeActivity: toText(i.homeActivity),
      }),
    ),
  }));
}

export function isBlank(text: TextDraft): boolean {
  return !text.ar.trim() && !text.en.trim();
}

function clean(text: TextDraft): LocalizedText | null {
  return isBlank(text) ? null : { ar: text.ar.trim() || null, en: text.en.trim() || null };
}

/** The items as they are sent, in the order of the tool. What an item cannot have is left out, typed or not. */
export function toItems(draft: Draft, needsSubject: NeedsSubject): ChecklistItemInput[] {
  return draft.flatMap((section) =>
    section.items.map((item) => {
      const isQuantity = item.type === 'Quantity';
      const goal = clean(item.goal);
      return {
        id: item.id,
        section: clean(section.name),
        name: clean(item.name),
        type: item.type,
        unit: isQuantity ? clean(item.unit) : null,
        target: isQuantity ? item.target : null,
        direction: isQuantity ? item.direction : null,
        ageFromMonths: item.ageFromMonths,
        ageToMonths: item.ageToMonths,
        skillArea: item.skillArea?.id ?? null,
        goal,
        subject: goal && needsSubject(item) ? item.subject : null,
        strategy: goal && item.strategy,
        homeActivity: goal && clean(item.homeActivity),
      };
    }),
  );
}

export function itemCount(draft: Draft): number {
  return draft.reduce((sum, section) => sum + section.items.length, 0);
}

/** The keys of the items in the order they are sent. */
export function itemKeys(draft: Draft): number[] {
  return draft.flatMap((section) => section.items.map((item) => item.key));
}

export function findItem(draft: Draft, key: number): ItemDraft | undefined {
  return draft.flatMap((section) => section.items).find((item) => item.key === key);
}

export function changeSection(draft: Draft, key: number, part: Partial<SectionDraft>): Draft {
  return draft.map((section) => (section.key === key ? { ...section, ...part } : section));
}

export function changeItem(draft: Draft, key: number, part: Partial<ItemDraft>): Draft {
  return draft.map((section) =>
    section.items.some((item) => item.key === key)
      ? {
          ...section,
          items: section.items.map((item) => (item.key === key ? { ...item, ...part } : item)),
        }
      : section,
  );
}

export function removeItem(draft: Draft, key: number): Draft {
  return draft.map((section) =>
    section.items.some((item) => item.key === key)
      ? { ...section, items: section.items.filter((item) => item.key !== key) }
      : section,
  );
}

/** Puts new items in a section, at its end or at an index. */
export function insertItems(
  draft: Draft,
  sectionKey: number,
  items: readonly ItemDraft[],
  index = Infinity,
): Draft {
  return draft.map((section) =>
    section.key === sectionKey
      ? {
          ...section,
          items: [...section.items.slice(0, index), ...items, ...section.items.slice(index)],
        }
      : section,
  );
}

/** Moves an item to a place in a section: its own or another. The index is the one it has afterwards. */
export function placeItem(draft: Draft, key: number, sectionKey: number, index?: number): Draft {
  const item = findItem(draft, key);
  return item ? insertItems(removeItem(draft, key), sectionKey, [item], index) : draft;
}

/** Moves an item one place up (-1) or down (1). At the edge of its section it goes into the next one. */
export function moveItem(draft: Draft, key: number, delta: 1 | -1): Draft {
  const at = draft.findIndex((section) => section.items.some((item) => item.key === key));
  const index = draft[at].items.findIndex((item) => item.key === key) + delta;
  if (index >= 0 && index < draft[at].items.length) {
    return placeItem(draft, key, draft[at].key, index);
  }
  const next = draft[at + delta];
  return next ? placeItem(draft, key, next.key, delta < 0 ? undefined : 0) : draft;
}

export function moveSection(draft: Draft, index: number, delta: 1 | -1): Draft {
  const next = [...draft];
  const [section] = next.splice(index, 1);
  next.splice(index + delta, 0, section);
  return next;
}

/** Everything the API would refuse, as far as it can be told here: by section, then by item, in tool order. */
export function problemsOf(draft: Draft, needsSubject: NeedsSubject): Problem[] {
  const names = new Set<string>();
  return draft.flatMap((section) => {
    const found: Problem[] = [];
    const add = (code: string, args?: Record<string, unknown>) =>
      found.push({ key: section.key, field: 'section', code, args });
    const name = JSON.stringify(clean(section.name));
    const inBoth = textProblem(section.name, { both: true, max: MAX_NAME });
    if (inBoth) add(inBoth.code, inBoth.args);
    // The API groups the items by the name of their section.
    else if (names.has(name)) add('catalog.checklists.sectionTwice');
    if (!section.items.length) add('catalog.checklists.sectionEmpty');
    names.add(name);
    return [...found, ...section.items.flatMap((item) => itemProblems(item, needsSubject(item)))];
  });
}

const REQUIRED = 'validation.required';
const OUT_OF_RANGE = 'validation.out_of_range';

function itemProblems(item: ItemDraft, needsSubject: boolean): Problem[] {
  const found: Problem[] = [];
  const add = (field: keyof ItemDraft, code: string | false, args?: Record<string, unknown>) => {
    if (code) found.push({ key: item.key, field, code, args });
  };
  const addText = (
    field: 'name' | 'unit' | 'goal' | 'homeActivity',
    rule: { both: boolean; max: number },
  ) => {
    const problem = textProblem(item[field], rule);
    if (problem) add(field, problem.code, problem.args);
  };

  addText('name', { both: true, max: MAX_NAME });
  if (item.type === 'Quantity') {
    addText('unit', { both: false, max: MAX_UNIT });
    add('target', item.target === null ? REQUIRED : item.target < 0 && OUT_OF_RANGE);
    add('direction', !item.direction && REQUIRED);
  }
  add('skillArea', !item.skillArea && REQUIRED);

  const { ageFromMonths: from, ageToMonths: to } = item;
  const isAge = (age: number) => Number.isInteger(age) && age >= 0 && age <= MAX_MONTHS;
  if (from !== null || to !== null) {
    add('ageFromMonths', from === null ? REQUIRED : !isAge(from) && OUT_OF_RANGE);
    add('ageToMonths', to === null ? REQUIRED : (!isAge(to) || (from ?? 0) > to) && OUT_OF_RANGE);
  }

  if (!isBlank(item.goal)) {
    addText('goal', { both: true, max: MAX_NAME });
    add('subject', needsSubject && !item.subject && REQUIRED);
    if (!isBlank(item.homeActivity)) addText('homeActivity', { both: false, max: MAX_ACTIVITY });
  }
  return found;
}

function textProblem(
  text: TextDraft,
  { both, max }: { both: boolean; max: number },
): Pick<Problem, 'code' | 'args'> | null {
  if (isBlank(text)) return { code: REQUIRED };
  if (both && (!text.ar.trim() || !text.en.trim())) return { code: 'validation.both_languages' };
  return Math.max(text.ar.trim().length, text.en.trim().length) > max
    ? { code: 'validation.max_length', args: { max } }
    : null;
}

/**
 * The API's errors about items, on the items as they were sent (`items[2].name.ar` is about the name of the third),
 * and the errors that are about something else.
 */
export function splitErrors(
  errors: readonly ApiFieldError[],
  sent: readonly number[],
): { problems: Problem[]; rest: ApiFieldError[] } {
  const problems: Problem[] = [];
  const rest: ApiFieldError[] = [];
  for (const error of errors) {
    const match = /^items\[(\d+)\]\.?(\w*)/.exec(error.field);
    const key = match && sent[Number(match[1])];
    if (key) {
      problems.push({ key, field: match[2], code: apiErrorKey(error.code), args: error.args });
    } else {
      rest.push(error);
    }
  }
  return { problems, rest };
}

/** The problems that may still be there: those of an item that was not changed since. */
export function stillStanding(problems: readonly Problem[], before: Draft, now: Draft): Problem[] {
  return problems.filter(({ key }) => findItem(before, key) === findItem(now, key));
}
