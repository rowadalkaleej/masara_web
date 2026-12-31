import { ApplicationRef, Provider, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { AuthService, EffectiveSettingsService, NotificationService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ConfirmService } from '@shared';
import { Subject, of } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { AcademicYearDetailsPage, AcademicYears } from './academic-years';

const year = {
  id: 'y1',
  nameAr: 'عام',
  nameEn: 'Year',
  startDate: '2026-08-30',
  endDate: '2027-06-24',
  status: 'Active',
  version: 1,
  terms: [
    {
      id: 't1',
      nameAr: 'فصل',
      nameEn: 'Term',
      sequence: 1,
      kind: 'Regular',
      startDate: '2026-08-30',
      endDate: '2027-01-07',
      status: 'Current',
    },
  ],
};

describe('academic years', () => {
  const open = async <T>(
    page: new () => T,
    inputs: Record<string, unknown> = {},
    { canManage = false, providers = [] as Provider[] } = {},
  ) => {
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: EducationApi,
          useValue: { years: () => of([year]), year: () => of(year) },
        },
        {
          provide: AuthService,
          useValue: { hasPermission: () => canManage, permissions: signal(new Set()) },
        },
        { provide: NotificationService, useValue: {} },
        {
          provide: EffectiveSettingsService,
          useValue: { dateFormat: signal('dd/MM/yyyy'), calendar: signal('gregorian') },
        },
        providers,
      ],
    });
    const fixture = TestBed.createComponent(page);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const words = (el: Element) => el.textContent.replace(/[\u2066-\u2069]/g, '').trim();

  it('lists each year with its first and last day in the format of the school', async () => {
    expect(words(await open(AcademicYears))).toContain('30/08/2026 – 24/06/2027');
  });

  it('shows the days of a year and of its terms in the format of the school', async () => {
    const text = words(await open(AcademicYearDetailsPage, { id: 'y1' }));
    expect(text).toContain('30/08/2026 – 24/06/2027');
    // In the table, and in the list that stands for the bar.
    expect(text.split('30/08/2026 – 07/01/2027')).toHaveLength(3);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('has the terms of a year in a list, each value under its heading', async () => {
    const el = await open(AcademicYearDetailsPage, { id: 'y1' }, { canManage: true });
    const list = el.querySelector('app-data-table')!;
    expect([...list.querySelectorAll('th')].map(words)).toEqual([
      '#',
      'en.definitions.fields.name',
      'en.education.fields.kind',
      'en.education.fields.dates',
      'en.definitions.fields.status',
      'en.common.actions',
    ]);
    const cells = [...list.querySelectorAll('tbody tr td')];
    expect(cells.slice(0, 5).map(words)).toEqual([
      '1',
      'فصل',
      'en.education.terms.kinds.Regular',
      '30/08/2026 – 07/01/2027',
      'en.education.status.Current',
    ]);
    expect(
      [...cells[5].querySelectorAll('button')].map((b) => b.getAttribute('aria-label')),
    ).toEqual(['en.definitions.actions.edit فصل', 'en.definitions.actions.delete فصل']);
  });

  it('has no column of buttons for who only reads the year', async () => {
    const el = await open(AcademicYearDetailsPage, { id: 'y1' });
    expect(el.querySelectorAll('app-data-table th')).toHaveLength(5);
    expect(el.querySelector('app-data-table button')).toBeNull();
  });

  describe('while a year is read again after a save', () => {
    async function openYear() {
      const answers: Subject<object>[] = [];
      const dialog = { open: vi.fn(() => ({ afterClosed: () => of({}) })) };
      const ask = vi.fn(async () => false);
      const el = await open(
        AcademicYearDetailsPage,
        { id: 'y1' },
        {
          canManage: true,
          providers: [
            {
              provide: EducationApi,
              useValue: {
                year: () => {
                  answers.push(new Subject());
                  return answers.at(-1)!;
                },
              },
            },
            { provide: MatDialog, useValue: dialog },
            { provide: ConfirmService, useValue: { ask } },
            { provide: NotificationService, useValue: { success: vi.fn() } },
          ],
        },
      );
      const settle = () => TestBed.inject(ApplicationRef).whenStable();
      const answer = async (version: number) => {
        answers.at(-1)!.next({ ...year, version });
        await settle();
      };
      const button = (name: string) =>
        [...el.querySelectorAll('button')].find(
          (b) => b.textContent.includes(name) || b.getAttribute('aria-label') === name,
        )!;
      await answer(1);
      button('education.terms.new').click();
      await settle();
      return { el, answers, answer, settle, button, opened: () => [dialog, ask] as const };
    }

    it.each([
      'en.definitions.actions.edit',
      'en.education.years.actions.complete',
      'en.education.terms.new',
      'en.definitions.actions.edit فصل',
      'en.definitions.actions.delete فصل',
    ])('"%s" waits, with the focus on it and the page as it was', async (name) => {
      const { el, answer, settle, button, opened } = await openYear();
      const calls = () => {
        const [dialog, ask] = opened();
        return dialog.open.mock.calls.length + ask.mock.calls.length;
      };
      expect(calls()).toBe(1);
      const pressed = button(name);
      pressed.focus();
      pressed.click();
      await settle();
      expect(calls()).toBe(1);
      expect(el.textContent).toContain('30/08/2026');
      expect(pressed.getAttribute('aria-disabled')).toBe('true');

      await answer(2);
      expect(button(name)).toBe(pressed);
      expect(document.activeElement).toBe(pressed);
      pressed.click();
      await settle();
      expect(calls()).toBe(2);
    });

    it('says that it could not be read, and tries again', async () => {
      const { el, answers, answer, settle, button } = await openYear();
      answers.at(-1)!.error({ status: 503 });
      await settle();
      expect(el.querySelector('app-data-table')).toBeNull();
      el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
      await settle();
      await answer(2);
      expect(button('education.terms.new').getAttribute('aria-disabled')).toBeNull();
    });
  });

  describe('gives the focus, once the year is read again,', () => {
    const [term] = year.terms;
    const planned = { ...year, status: 'Planned' };

    /** Presses the button in a year that is `before`, confirms, and reads the year that is `after`. */
    async function press(name: string, before: object, after: object) {
      const read = vi.fn().mockReturnValueOnce(of(before)).mockReturnValue(of(after));
      const done = () => of(undefined);
      const el = await open(
        AcademicYearDetailsPage,
        { id: 'y1' },
        {
          canManage: true,
          providers: [
            { provide: EducationApi, useValue: { year: read, yearAction: done, deleteTerm: done } },
            { provide: ConfirmService, useValue: { ask: async () => true } },
            { provide: NotificationService, useValue: { success: vi.fn() } },
          ],
        },
      );
      const button = [...el.querySelectorAll('button')].find(
        (b) => b.textContent.includes(name) || b.getAttribute('aria-label') === name,
      )!;
      button.focus();
      button.click();
      const settle = () => TestBed.inject(ApplicationRef).whenStable();
      await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
      await settle();
      expect(button.isConnected).toBe(false);
      return document.activeElement!;
    }

    it.each([
      ['activate', 'Planned', 'Active', 'complete'],
      ['complete', 'Active', 'Completed', 'activate'],
      ['activate', 'Completed', 'Active', 'complete'],
    ])('from "%s" of a %s year that is now %s to "%s"', async (action, from, to, next) => {
      const focused = await press(
        `education.years.actions.${action}`,
        { ...year, status: from },
        { ...year, status: to },
      );
      expect(focused.tagName).toBe('BUTTON');
      expect(focused.textContent).toContain(`education.years.actions.${next}`);
    });

    it('from "Archive" to the title of the page, because nothing can be done any more', async () => {
      const focused = await press(
        'education.years.actions.archive',
        { ...year, status: 'Completed' },
        { ...year, status: 'Archived' },
      );
      expect(focused.tagName).toBe('H1');
    });

    it.each([
      ['the next one', [{ ...term, id: 't2', nameAr: 'ثان' }], 'en.definitions.actions.delete ثان'],
      ['"Add" after the last one', [], 'education.terms.new'],
    ])('of a term that is deleted to %s', async (_, left, name) => {
      const focused = await press(
        'en.definitions.actions.delete فصل',
        { ...planned, terms: [term, ...left] },
        { ...planned, terms: left },
      );
      expect(focused.tagName).toBe('BUTTON');
      expect(focused.getAttribute('aria-label') ?? focused.textContent).toContain(name);
    });
  });
});
