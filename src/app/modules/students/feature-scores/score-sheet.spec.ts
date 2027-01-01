import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BranchContextService, provideTheme } from '@core';
import { Observable, Subject, of } from 'rxjs';
import { ScoreSheet } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { ScoreSheetPage } from './score-sheet';
import {
  canBePressed,
  expectFocusOn,
  expectFocusNotNowOn,
  expectFocusWaitsOn,
} from '@shared/testing';

const scale = {
  gradeSubjectId: 'gs1',
  subjectNameAr: 'علوم',
  subjectNameEn: 'Science',
  maxMark: 50,
  passMark: 25,
  layout: 'Marks',
};
const sheet = {
  groupId: 'g1',
  termId: 't1',
  period: null,
  scale,
  components: [{ id: 'c1', nameAr: 'اختبار', nameEn: 'Test', maxMark: 20 }],
  canEnter: true,
  canApprove: false,
  yearOpen: true,
  rows: [
    {
      enrolmentId: 'e1',
      studentNumber: 'RA-7',
      fullNameAr: 'سالم',
      fullNameEn: 'Salem',
      marks: [],
    },
  ],
} as unknown as ScoreSheet;

describe('the entry of scores', () => {
  /** Opens the sheet of the only group and subject. */
  async function open(
    saving: Observable<ScoreSheet> = of(sheet),
    acting: Observable<ScoreSheet> = of(sheet),
  ) {
    const answers: Subject<ScoreSheet>[] = [];
    const saveSheet = vi.fn<(body: unknown) => typeof saving>(() => saving);
    const sheetAction = vi.fn(() => acting);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        {
          provide: BranchContextService,
          useValue: { activeBranch: signal(null), activeBranchId: signal('b1') },
        },
        {
          provide: StudentsApi,
          useValue: {
            years: () => of([{ id: 'y1', nameAr: 'عام', nameEn: 'Year', status: 'Active' }]),
            year: () =>
              of({
                terms: [{ id: 't1', kind: 'Regular', nameAr: 'ف', nameEn: 'T', status: 'Active' }],
              }),
            groups: () => of([{ id: 'g1', nameAr: 'فصل', nameEn: 'Class' }]),
            sheetSubjects: () => of([{ scale, canEnter: true }]),
            masteryLevels: () => of([]),
            saveSheet,
            sheetAction,
            sheet: () => {
              const answer = new Subject<ScoreSheet>();
              answers.push(answer);
              return answer;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ScoreSheetPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('students.scores.pick');
    el.querySelector<HTMLElement>('#score-group')!.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLElement>('mat-option')]
      .find((o) => o.textContent!.includes('فصل'))!
      .click();
    await fixture.whenStable();
    const enter = async (mark: string) => {
      const cell = el.querySelector<HTMLInputElement>('[data-cell="0:0"]')!;
      cell.value = mark;
      cell.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const subjects = async () => {
      el.querySelector<HTMLElement>('#score-subject')!.click();
      await fixture.whenStable();
      const option = [...document.querySelectorAll('mat-option')].at(-1)!;
      return [...option.querySelectorAll('bdi')].map((name) => name.textContent);
    };
    const settle = () => fixture.whenStable();
    return {
      ...{ el, answers, enter, subjects, settle, saveSheet, sheetAction },
      button: (name: string) =>
        [...el.querySelectorAll('button')].find((b) => b.textContent.includes(name))!,
      /** Presses a key in the cell that has the focus, as somebody who goes through the marks does. */
      key: async (key: string) => {
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
        await settle();
      },
    };
  }

  it('has the two names of a subject as elements of their own', async () => {
    const { subjects } = await open();
    expect(await subjects()).toEqual([scale.subjectNameAr, scale.subjectNameEn]);
  });

  it('says that a sheet loads until it is there', async () => {
    const { el, answers, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    answers[0].next(sheet);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
  });

  it('says that a sheet could not be read, and tries again', async () => {
    const { el, answers, settle } = await open();
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answers[1].next(sheet);
    await settle();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
  });

  it('has "Save" only with a change, which waits while it is sent and keeps the focus when it is refused', async () => {
    const saved = new Subject<ScoreSheet>();
    const { el, answers, settle, enter } = await open(saved);
    answers[0].next(sheet);
    await settle();
    const save = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('common.save'),
    )!;
    save.focus();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
    await enter('15');
    save.focus();
    save.click();
    await settle();
    expectFocusWaitsOn('common.save');
    saved.error({ status: 503, code: 'unexpected' });
    await settle();
    expect(canBePressed(expectFocusOn('common.save'))).toBe(true);
  });

  it('keeps the sheet in sight while it is read again after saving', async () => {
    const { el, answers, settle, enter } = await open();
    answers[0].next(sheet);
    await settle();
    await enter('15');
    const save = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('common.save'),
    )!;
    save.focus();
    save.click();
    await settle();
    expect(answers).toHaveLength(2);
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
    answers[1].next(sheet);
    await settle();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
  });

  /** Two students and two tests, with a mark, an absence, an exemption and nothing yet. */
  const mark = (componentId: string, mark: number | null, other = {}) => ({
    ...{ componentId, mark, isAbsent: false, isExempt: false, status: 'Draft', publishedAt: null },
    ...other,
  });
  const marked = {
    ...sheet,
    components: [
      ...sheet.components,
      { id: 'c2', nameAr: 'مشروع', nameEn: 'Project', maxMark: 20 },
    ],
    rows: [
      { ...sheet.rows[0], marks: [mark('c1', 15), mark('c2', null, { isAbsent: true })] },
      {
        ...sheet.rows[0],
        enrolmentId: 'e2',
        studentNumber: 'RA-8',
        marks: [mark('c1', null, { isExempt: true })],
      },
    ],
  } as unknown as ScoreSheet;

  async function openMarked(
    extra: Partial<ScoreSheet> = {},
    saving?: Observable<ScoreSheet>,
    acting?: Observable<ScoreSheet>,
  ) {
    const page = await open(saving, acting);
    page.answers[0].next({ ...marked, ...extra });
    await page.settle();
    const cell = (at: string) => page.el.querySelector<HTMLInputElement>(`[data-cell="${at}"]`)!;
    const type = async (at: string, text: string) => {
      cell(at).value = text;
      cell(at).dispatchEvent(new Event('change'));
      await page.settle();
    };
    return { ...page, cell, type };
  }

  it.each([
    ['who enters the marks', {}],
    ['who only approves them', { canEnter: false, canApprove: true }],
  ])('has nothing to save for %s after a walk through the cells', async (_, extra) => {
    const { cell, key, button, sheetAction, settle } = await openMarked(extra);
    cell('0:0').focus();
    for (const [pressed, at] of [
      ['ArrowDown', '1:0'],
      ['ArrowUp', '0:0'],
      ['ArrowLeft', '0:1'],
      ['Enter', '1:1'],
      ['ArrowRight', '1:0'],
    ]) {
      await key(pressed);
      expect(document.activeElement).toBe(cell(at));
    }
    const next = button(
      'canApprove' in extra ? 'students.scores.approve' : 'students.scores.submit',
    );
    expect(canBePressed(next)).toBe(true);
    next.click();
    await settle();
    expect(sheetAction).toHaveBeenCalledOnce();
  });

  it('saves only what is another mark than the saved one, also one that was cleared', async () => {
    const { el, type, button, settle, saveSheet } = await openMarked();
    await type('0:0', '12');
    await type('1:1', 'x');
    expect(el.querySelectorAll('.cell.bad')).toHaveLength(1);
    expect(canBePressed(button('common.save'))).toBe(true);
    // Back to what is saved, each in another way.
    await type('0:0', '15.0');
    await type('1:1', ' ');
    expect(el.querySelectorAll('.cell.bad')).toHaveLength(0);
    button('common.save').focus();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');

    await type('0:0', '');
    await type('0:1', '0');
    button('common.save').click();
    await settle();
    const { entries } = saveSheet.mock.calls[0][0] as { entries: object[] };
    expect(entries).toEqual([
      expect.objectContaining({
        enrolmentId: 'e1',
        componentId: 'c1',
        mark: null,
        isAbsent: false,
      }),
      expect.objectContaining({ enrolmentId: 'e1', componentId: 'c2', mark: 0, isAbsent: false }),
    ]);
  });

  it('says why an unsaved sheet is not submitted, approved or published, and keeps the focus there', async () => {
    const { enter, button, sheetAction, settle } = await openMarked({ canApprove: true });
    await enter('12');
    for (const name of ['submit', 'approve', 'publish']) {
      const pressed = button(`students.scores.${name}`);
      pressed.focus();
      pressed.click();
      await settle();
      expectFocusNotNowOn(`students.scores.${name}`, 'students.scores.saveFirst');
    }
    expect(sheetAction).not.toHaveBeenCalled();
    await enter('15');
    expect(canBePressed(button('students.scores.submit'))).toBe(true);
  });

  it('does not submit a sheet whose mark was typed the moment before', async () => {
    const { cell, button, sheetAction, settle } = await openMarked({ canApprove: true });
    cell('0:0').value = '12';
    cell('0:0').dispatchEvent(new Event('change'));
    // The buttons do not show it yet.
    for (const name of ['submit', 'approve', 'publish']) button(`students.scores.${name}`).click();
    await settle();
    expect(sheetAction).not.toHaveBeenCalled();
    expect(cell('0:0').value).toBe('12');
  });

  /** The sheet with other marks of the first student. */
  const withMarks = (c1: number, c2: number | null, canEnter = true) =>
    ({
      ...marked,
      canEnter,
      canApprove: true,
      rows: [
        {
          ...marked.rows[0],
          marks: [mark('c1', c1), c2 === null ? marked.rows[0].marks[1] : mark('c2', c2)],
        },
        marked.rows[1],
      ],
    }) as unknown as ScoreSheet;

  describe('while the marks are sent and the sheet is read again', () => {
    async function save() {
      const saving = new Subject<ScoreSheet>();
      const page = await openMarked({ canApprove: true }, saving);
      await page.type('0:0', '12');
      await page.type('1:1', '9');
      page.button('common.save').click();
      await page.settle();
      return { ...page, saving };
    }

    it('keeps a mark that is typed then, as one that is still to be saved', async () => {
      const { type, cell, button, settle, saving, answers, saveSheet } = await save();
      await type('0:1', '7');
      saving.next(sheet);
      await settle();
      await type('1:0', '8');
      const read = withMarks(12, null);
      const second = { ...read.rows[1], marks: [...read.rows[1].marks, mark('c2', 9)] };
      answers[1].next({ ...read, rows: [read.rows[0], second] } as ScoreSheet);
      await settle();
      expect(['0:0', '0:1', '1:0', '1:1'].map((at) => cell(at).value)).toEqual([
        ...['12', '7', '8', '9'],
      ]);
      button('students.scores.submit').focus();
      expectFocusNotNowOn('students.scores.submit', 'students.scores.saveFirst');

      button('common.save').click();
      await settle();
      const { entries } = saveSheet.mock.calls[1][0] as { entries: object[] };
      expect(entries).toEqual([
        expect.objectContaining({ enrolmentId: 'e1', componentId: 'c2', mark: 7 }),
        expect.objectContaining({ enrolmentId: 'e2', componentId: 'c1', mark: 8 }),
      ]);
    });

    it.each([
      ['before the answer', true],
      ['before the sheet is read again', false],
    ])('keeps the old mark when somebody goes back to it %s', async (_, isEarly) => {
      const { type, cell, button, settle, saving, answers } = await save();
      if (isEarly) await type('0:0', '15');
      saving.next(sheet);
      await settle();
      if (!isEarly) await type('0:0', '15');
      answers[1].next(withMarks(12, null));
      await settle();
      expect(cell('0:0').value).toBe('15');
      expect(canBePressed(button('common.save'))).toBe(true);
    });

    it('shows what was saved, also when somebody else has changed it since', async () => {
      const { cell, button, settle, saving, answers } = await save();
      saving.next(sheet);
      await settle();
      // No old mark comes back in between.
      expect(cell('0:0').value).toBe('12');
      answers[1].next(withMarks(14, null));
      await settle();
      expect(cell('0:0').value).toBe('14');
      button('common.save').focus();
      expectFocusNotNowOn('common.save', 'common.nothingToSave');
    });

    it('keeps all of it when the API refuses, and has nothing to save when it is what was there', async () => {
      const { type, cell, button, settle, saving } = await save();
      await type('0:0', '15');
      await type('1:1', '');
      saving.error({ status: 503, code: 'unexpected' });
      await settle();
      expect(cell('0:0').value).toBe('15');
      button('common.save').focus();
      expectFocusNotNowOn('common.save', 'common.nothingToSave');
    });

    it('keeps what was typed when the sheet cannot be read again at once', async () => {
      const { el, type, cell, settle, saving, answers } = await save();
      await type('0:1', '7');
      saving.next(sheet);
      await settle();
      answers[1].error({ status: 503, code: 'unexpected' });
      await settle();
      el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
      await settle();
      answers[2].next(withMarks(14, null));
      await settle();
      expect([cell('0:0').value, cell('0:1').value]).toEqual(['14', '7']);
    });

    it('sends nothing else until the sheet is there again', async () => {
      const { cell, button, settle, saving, answers, saveSheet, sheetAction } = await save();
      const press = async () => {
        for (const name of ['common.save', 'students.scores.submit', 'students.scores.publish'])
          button(name).click();
        await settle();
      };
      await press();
      saving.next(sheet);
      await press();
      cell('0:0').focus();
      await press();
      expect(saveSheet).toHaveBeenCalledOnce();
      expect(sheetAction).not.toHaveBeenCalled();
      answers[1].next(withMarks(12, 9));
      await settle();
      expect(document.activeElement).toBe(cell('0:0'));
    });
  });

  it('submits once, however quickly it is pressed, and keeps a mark that is typed meanwhile', async () => {
    const acting = new Subject<ScoreSheet>();
    const page = await openMarked({ canApprove: true }, undefined, acting);
    const submit = page.button('students.scores.submit');
    submit.click();
    submit.click();
    page.button('students.scores.approve').click();
    await page.type('0:1', '7');
    acting.next(sheet);
    await page.settle();
    page.answers[1].next(withMarks(15, null));
    await page.settle();
    expect(page.sheetAction).toHaveBeenCalledOnce();
    expect(page.cell('0:1').value).toBe('7');
    expect(canBePressed(page.button('common.save'))).toBe(true);
  });

  it('keeps nothing typed when the marks can no longer be entered', async () => {
    const acting = new Subject<ScoreSheet>();
    const page = await openMarked({ canApprove: true }, undefined, acting);
    page.button('students.scores.submit').click();
    await page.type('0:1', '7');
    acting.next(sheet);
    await page.settle();
    page.answers[1].next(withMarks(15, null, false));
    await page.settle();
    expect(page.cell('0:1').value).toBe('غ');
    expect(canBePressed(page.button('students.scores.approve'))).toBe(true);
  });
});
