import { AuditChange, HistoryWords, listText, localText, named } from '@shared';
import { LocalizedText } from '../data-access/catalog.api';

/** An item of a checklist's version as the API stores it, in the order they are filled in. */
interface Item {
  section: LocalizedText | null;
  skillItem: string;
  objective: string | null;
}

/** One line of the history: what happened (a key of `catalog.checklists.changes`), and to which skill items. */
interface Change {
  key: 'items' | 'added' | 'removed' | 'moved' | 'reordered' | 'objective' | 'section';
  items: string[];
  /** The section the items moved to, or the new name of one. */
  section?: LocalizedText | null;
  /** The name a section had. */
  before?: LocalizedText | null;
}

/** How many skill items a line names. The rest is a count. */
const NAMED = 5;

/** The skill items the words below name. */
export function itemsToName(from: unknown, to: unknown): readonly string[] {
  return changesOf(from, to).flatMap((change) => change.items.slice(0, NAMED));
}

/** The items of a new version, or what a change did to them. */
export function itemsInWords(from: unknown, to: unknown, words: HistoryWords): AuditChange[] {
  const { t, language, nameOf } = words;
  return changesOf(from, to).map(({ key, items, section, before }) => {
    const name = localText(language, section);
    const label = t(`catalog.checklists.changes.${key}`, { section: name && named(name) });
    if (key === 'section') {
      return { label, from: localText(language, before), to: localText(language, section) };
    }
    const rest = items.length - NAMED;
    const texts = [
      ...items.slice(0, NAMED).map((id) => named(nameOf(id))),
      ...(rest > 0 ? [t('catalog.checklists.changes.more', { n: rest })] : []),
    ];
    return { label, from: null, to: listText(texts, language) || '—' };
  });
}

function changesOf(from: unknown, to: unknown): Change[] {
  const now = parse(to);
  // A new version: what it holds is all there is to say.
  if (from === undefined || from === null) return [{ key: 'items', items: ids(now) }];
  const old = parse(from);
  const was = new Map(old.map((item, index) => [item.skillItem, { item, index }]));
  const stays = new Set(ids(now));
  const kept = now.filter((item) => was.has(item.skillItem));
  const renamed = renamedSections(old, now, was);
  // A renamed section is told once, not as a move of each of its items.
  const newKeys = new Map([...renamed].map(([section, item]) => [section, keyOf(item)]));
  const moved = kept.filter((item) => {
    const section = keyOf(was.get(item.skillItem)!.item);
    return (newKeys.get(section) ?? section) !== keyOf(item);
  });
  const stayed = kept.filter((item) => !moved.includes(item));
  const inOrder = longestAscending(stayed.map((item) => was.get(item.skillItem)!.index));

  const changes: Change[] = [
    { key: 'added', items: ids(now.filter((item) => !was.has(item.skillItem))) },
    { key: 'removed', items: ids(old.filter((item) => !stays.has(item.skillItem))) },
    ...[...new Set(moved.map(keyOf))].map((section): Change => {
      const here = moved.filter((item) => keyOf(item) === section);
      return { key: 'moved', items: ids(here), section: here[0].section };
    }),
    {
      key: 'reordered',
      items: ids(stayed.filter((item) => !inOrder.has(was.get(item.skillItem)!.index))),
    },
    {
      key: 'objective',
      items: ids(kept.filter((item) => item.objective !== was.get(item.skillItem)!.item.objective)),
    },
  ];
  return [
    ...changes.filter((change) => change.items.length),
    ...[...renamed].map(([section, item]): Change => ({
      key: 'section',
      items: [],
      section: item.section,
      before: old.find((o) => keyOf(o) === section)!.section,
    })),
  ];
}

const ids = (items: readonly Item[]) => items.map((item) => item.skillItem);
const keyOf = ({ section }: Item) => JSON.stringify([section?.ar ?? null, section?.en ?? null]);

/** By its old name, an item of each section that only has another name now: the old one is gone, the new one is new. */
function renamedSections(
  old: readonly Item[],
  now: readonly Item[],
  was: ReadonlyMap<string, { item: Item }>,
): Map<string, Item> {
  const before = new Set(old.map(keyOf));
  const after = new Set(now.map(keyOf));
  const taken = new Set<string>();
  const renamed = new Map<string, Item>();
  for (const item of now) {
    const from = was.get(item.skillItem);
    if (!from || before.has(keyOf(item)) || taken.has(keyOf(item))) continue;
    const section = keyOf(from.item);
    if (after.has(section) || renamed.has(section)) continue;
    renamed.set(section, item);
    taken.add(keyOf(item));
  }
  return renamed;
}

/** The most numbers that are in ascending order already: those left out are the ones that were moved. */
function longestAscending(numbers: readonly number[]): Set<number> {
  const best: { length: number; before: number }[] = [];
  let last = -1;
  numbers.forEach((n, i) => {
    best[i] = { length: 1, before: -1 };
    for (let j = 0; j < i; j++) {
      if (numbers[j] < n && best[j].length + 1 > best[i].length) {
        best[i] = { length: best[j].length + 1, before: j };
      }
    }
    if (last < 0 || best[i].length > best[last].length) last = i;
  });
  const kept = new Set<number>();
  for (let i = last; i >= 0; i = best[i].before) kept.add(numbers[i]);
  return kept;
}

function parse(value: unknown): Item[] {
  try {
    const items: unknown = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}
