import { unmarked } from '@shared';
import { itemsInWords, itemsToName } from './checklist-changes';

const WORDS = {
  t: (key: string, params?: Record<string, unknown>) =>
    [key.split('.').at(-1), ...Object.values(params ?? {}).filter((v) => v !== '')].join(' '),
  language: 'en',
  nameOf: (id: string) => id.toUpperCase(),
  date: (value: string) => value,
};
const item = (skillItem: string, section = 'Listening', objective: string | null = null) => ({
  section: { ar: `${section} ar`, en: section },
  skillItem,
  objective,
});
type Item = ReturnType<typeof item>;
/** Each change as "label: before > after", over the items as the API stores them. */
const told = (from: Item[] | undefined, to: Item[]) =>
  itemsInWords(from && JSON.stringify(from), JSON.stringify(to), WORDS).map(
    ({ label, from: before, to: after }) =>
      unmarked(`${label}: ${before === null ? '' : `${before} > `}${after}`),
  );

describe('the changes of the items of a checklist', () => {
  it('tells what was added and what was removed', () => {
    expect(told([item('a'), item('b')], [item('a'), item('c'), item('d')])).toEqual([
      'added: C and D',
      'removed: B',
    ]);
  });

  it('tells what moved to another section, by section', () => {
    expect(
      told(
        [item('a'), item('b'), item('c'), item('d', 'Speaking'), item('e', 'Play')],
        [
          item('a'),
          item('d', 'Speaking'),
          item('b', 'Speaking'),
          item('c', 'Play'),
          item('e', 'Play'),
        ],
      ),
    ).toEqual(['moved Speaking: B', 'moved Play: C']);
  });

  it('names only what took another place in the order', () => {
    expect(
      told(
        [item('a'), item('b'), item('c'), item('d')],
        [item('d'), item('a'), item('b'), item('c')],
      ),
    ).toEqual(['reordered: D']);
  });

  it('tells the new name of a section once, not as a move of each item', () => {
    expect(
      told(
        [item('a'), item('b'), item('c', 'Play')],
        [item('a', 'Hearing'), item('b', 'Hearing'), item('c', 'Play')],
      ),
    ).toEqual(['section Hearing: Listening > Hearing']);
  });

  it('tells which items have another objective', () => {
    expect(told([item('a'), item('b')], [item('a', 'Listening', 'o1'), item('b')])).toEqual([
      'objective: A',
    ]);
  });

  it('shortens a long list with a count, and looks up only the names it shows', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => item(id));
    expect(told(undefined, many)).toEqual(['items: A, B, C, D, E, and more 2']);
    expect(itemsToName(undefined, JSON.stringify(many))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('says that a version has no items, and nothing when nothing changed', () => {
    expect(told(undefined, [])).toEqual(['items: —']);
    expect(told([item('a')], [item('a')])).toEqual([]);
    expect(itemsInWords('not json', '[]', WORDS)).toEqual([]);
  });
});
