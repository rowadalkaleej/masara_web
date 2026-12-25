import { ChecklistFileProblem, ChecklistFileRow } from '../data-access/checklists.api';
import { messageOf, noticesOf, problemsOf, ranges, rowsOf } from './checklist-file';

const row = (n: number, extra: Partial<ChecklistFileRow> = {}): ChecklistFileRow => ({
  row: n,
  section: { ar: 'الاستماع', en: 'Listening' },
  ageRangeText: '12-24',
  ageFromMonths: 12,
  ageToMonths: 24,
  item: { ar: 'يشير', en: 'Points' },
  skillAreaText: 'talking',
  skillArea: { id: 't', code: 'TALK', nameAr: 'التحدث', nameEn: 'Talking' },
  goal: { ar: 'يفهم', en: 'Understands' },
  strategyText: null,
  strategy: null,
  homeActivity: null,
  ...extra,
});
const problem = (
  n: number | null,
  column: ChecklistFileProblem['column'],
  code: string,
): ChecklistFileProblem => ({ row: n, column, code });
const preview = (
  rows: ChecklistFileRow[],
  errors: ChecklistFileProblem[] = [],
  notices: ChecklistFileProblem[] = [],
) => ({ canConfirm: !errors.length, rows, errors, notices });

describe('the preview of a checklist file', () => {
  it('writes rows that follow each other as one span', () => {
    expect(ranges([2, 3, 4, 7, 9, 10])).toBe('2–4, 7, 9–10');
    expect(ranges([5])).toBe('5');
    expect(ranges([])).toBe('');
  });

  it('says the same notice about a column once, with its rows', () => {
    const notices = [2, 3, 4, 7].map((n) =>
      problem(n, 'itemEn', 'catalog.checklist_file.english_missing'),
    );
    const other = problem(3, 'ageRange', 'catalog.checklist_file.no_age_range');
    expect(noticesOf(preview([], [], [...notices, other]))).toEqual([
      {
        key: 'catalog.errors.checklist_file.english_missing',
        columnKey: 'catalog.checklists.load.columns.itemEn',
        rows: '2–4, 7',
      },
      {
        key: 'catalog.errors.checklist_file.no_age_range',
        columnKey: 'catalog.checklists.load.columns.ageRange',
        rows: '3',
      },
    ]);
  });

  it('has words of its own for codes that say too little about a file', () => {
    const key = (column: ChecklistFileProblem['column'], code: string) =>
      messageOf(problem(2, column, code));
    expect(key('itemAr', 'catalog.skill_items.name_taken').key).toBe(
      'catalog.errors.checklist_file.item_exists',
    );
    expect(key('ageRange', 'validation.out_of_range').key).toBe(
      'catalog.errors.checklist_file.ages_out_of_range',
    );
    expect(key('goalAr', 'validation.too_long')).toEqual({
      key: 'validation.max_length',
      args: { max: 200 },
    });
    expect(key('homeActivityEn', 'validation.too_long').args).toEqual({ max: 2000 });
    expect(key('skillArea', 'validation.required').key).toBe('validation.required');
  });

  it('puts an error in the cell of its column, and one about the row on the row', () => {
    const [first, second] = rowsOf(
      preview(
        [row(2), row(3)],
        [
          problem(null, null, 'catalog.checklist_file.no_items'),
          problem(3, null, 'catalog.checklist_file.outside_template'),
          problem(3, 'goalEn', 'validation.too_long'),
        ],
      ),
      'en',
    );
    expect(first.invalid).toBe(false);
    expect(second.invalid).toBe(true);
    expect(second.errors).toHaveLength(1);
    expect(second.cells.filter((c) => c.errors.length).map((c) => c.column)).toEqual(['goal']);
  });

  it('shows what was understood, and what was written where nothing was', () => {
    const [good, bad] = rowsOf(
      preview([
        row(2, { item: { ar: 'يشير', en: 'يشير' } }),
        row(3, {
          ageRangeText: 'Dec-17',
          ageFromMonths: null,
          ageToMonths: null,
          skillAreaText: 'Speach',
          skillArea: null,
        }),
      ]),
      'ar',
    );
    const cell = (r: typeof good, column: string) => r.cells.find((c) => c.column === column)!;
    expect(cell(good, 'ageRange').texts).toEqual([{ text: '12–24', lang: null }]);
    expect(cell(good, 'skillArea').texts[0].text).toBe('التحدث');
    expect(cell(good, 'item').texts).toEqual([{ text: 'يشير', lang: 'ar' }]);
    expect(cell(good, 'goal').texts).toHaveLength(2);
    expect(cell(bad, 'ageRange')).toMatchObject({ texts: [{ text: 'Dec-17' }], asWritten: true });
    expect(cell(bad, 'skillArea')).toMatchObject({ texts: [{ text: 'Speach' }], asWritten: true });
    expect(cell(bad, 'strategy')).toMatchObject({ texts: [], asWritten: false });
  });

  it('knows which errors have a row to go to', () => {
    const errors = problemsOf(
      preview(
        [row(2)],
        [
          problem(1, 'skillArea', 'catalog.checklist_file.column_expected'),
          problem(2, 'itemAr', 'catalog.checklist_file.duplicate_item'),
        ],
      ),
    );
    expect(errors.map((e) => e.shown)).toEqual([false, true]);
  });
});
