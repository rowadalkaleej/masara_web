import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { Subject, of, throwError } from 'rxjs';
import { CalendarSettings } from '../data-access/models';
import { SchoolCalendarCard } from './school-calendar-card';
import { RenderOptions, alertsIn, buttonIn, refusal, render, settings } from './testing';
import { expectFocusWaitsOn } from '@shared/testing';

const DAYS = 'education.scheduling.schoolDays';
const LENGTH = 'education.scheduling.length';

async function open(api: RenderOptions['api'] = {}) {
  const screen = await render(SchoolCalendarCard, { api, inputs: { branchId: 'ruh' } });
  const { el, settle, type, submit } = screen;
  const boxes = () => [...el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  return {
    ...screen,
    checked: () => boxes().map((b) => b.checked),
    toggle: async (index: number) => {
      boxes()[index].click();
      await settle();
    },
    saveDays: () => submit('.days-form'),
    saveLength: async (hours: string, minutes: string) => {
      type('#length-hours', hours);
      type('#length-minutes', minutes);
      await submit('.length-form');
    },
    fields: () =>
      ['#length-hours', '#length-minutes'].map((s) => el.querySelector<HTMLInputElement>(s)!.value),
    toasts: () =>
      TestBed.inject(NotificationService)
        .notifications()
        .map((n) => n.messageKey),
  };
}

describe('SchoolCalendarCard', () => {
  it('shows the week from Sunday with the school days, and the length', async () => {
    const { el, checked, fields } = await open();
    const names = [...el.querySelectorAll('mat-checkbox')].map((c) => c.textContent!.trim());
    expect(names[0]).toBe(`${DAYS}.days.sunday`);
    expect(names[6]).toBe(`${DAYS}.days.saturday`);
    expect(checked()).toEqual([true, true, true, true, true, false, false]);
    expect(fields()).toEqual(['5', '30']);
    expect(el.querySelector('.not-set')).toBeNull();
  });

  it('says that the length is not set, and suggests none', async () => {
    const { el, fields } = await open({
      calendarSettings: () => of({ ...settings, schoolDayMinutes: null }),
    });
    expect(el.querySelector('.not-set')!.textContent).toBe(`${LENGTH}.notSet`);
    expect(fields()).toEqual(['', '']);
  });

  it('saves the days in the order of the week, and uses the version of each save for the next', async () => {
    const setSchoolDays = vi.fn(() =>
      of<CalendarSettings>({ ...settings, schoolDays: ['sunday', 'saturday'], version: 8 }),
    );
    const setSchoolDayLength = vi.fn(() =>
      of<CalendarSettings>({ ...settings, schoolDayMinutes: 360, version: 9 }),
    );
    const { toggle, saveDays, saveLength, checked, toasts } = await open({
      setSchoolDays,
      setSchoolDayLength,
    });
    for (const day of [6, 1, 2, 3, 4]) await toggle(day);
    await saveDays();
    expect(setSchoolDays).toHaveBeenLastCalledWith('ruh', ['sunday', 'saturday'], 7);
    expect(checked()).toEqual([true, false, false, false, false, false, true]);

    await saveLength('6', '');
    expect(setSchoolDayLength).toHaveBeenLastCalledWith('ruh', 360, 8);
    await saveDays();
    expect(setSchoolDays).toHaveBeenLastCalledWith('ruh', expect.anything(), 9);
    expect(toasts()).toEqual([`${DAYS}.saved`, `${LENGTH}.saved`, `${DAYS}.saved`]);
  });

  it('keeps what is typed for the length when the days are saved', async () => {
    const { type, saveDays, fields } = await open();
    type('#length-hours', '7');
    await saveDays();
    expect(fields()).toEqual(['7', '30']);
  });

  it('refuses a week without school days', async () => {
    const setSchoolDays = vi.fn();
    const { el, toggle, saveDays } = await open({ setSchoolDays });
    for (const day of [0, 1, 2, 3, 4]) await toggle(day);
    await saveDays();
    expect(alertsIn(el)).toEqual([`${DAYS}.atLeastOne`]);
    expect(setSchoolDays).not.toHaveBeenCalled();
    await toggle(0);
    expect(alertsIn(el)).toEqual([]);
  });

  it.each([
    ['0', '1', 1],
    ['', '330', 330],
    ['24', '0', 1440],
    ['٥', '٣٠', 330],
  ])('takes "%s" hours and "%s" minutes', async (hours, minutes, total) => {
    const setSchoolDayLength = vi.fn(() => of(settings));
    const { saveLength } = await open({ setSchoolDayLength });
    await saveLength(hours, minutes);
    expect(setSchoolDayLength).toHaveBeenCalledExactlyOnceWith('ruh', total, 7);
  });

  it.each([
    ['', '', 'validation.required'],
    ['0', '0', `${LENGTH}.range`],
    ['24', '1', `${LENGTH}.range`],
    ['-1', '0', `${LENGTH}.whole`],
    ['5', '1.5', `${LENGTH}.whole`],
    ['five', '', `${LENGTH}.whole`],
  ])('refuses "%s" hours and "%s" minutes, and takes a good length after it', async (h, m, key) => {
    const setSchoolDayLength = vi.fn(() => of(settings));
    const { el, saveLength } = await open({ setSchoolDayLength });
    await saveLength(h, m);
    expect(alertsIn(el)).toEqual([key]);
    expect(setSchoolDayLength).not.toHaveBeenCalled();
    await saveLength('5', '0');
    expect(setSchoolDayLength).toHaveBeenCalledTimes(1);
  });

  it('takes a length that was out of range once only its hours are changed', async () => {
    const setSchoolDayLength = vi.fn(() => of(settings));
    const { type, submit, saveLength } = await open({ setSchoolDayLength });
    await saveLength('24', '1');
    type('#length-hours', '6');
    await submit('.length-form');
    expect(setSchoolDayLength).toHaveBeenCalledExactlyOnceWith('ruh', 361, 7);
  });

  it('shows the latest values after someone else saved first, and saves with their version', async () => {
    const theirs: CalendarSettings = { schoolDays: ['monday'], schoolDayMinutes: 60, version: 12 };
    const setSchoolDays = vi
      .fn()
      .mockReturnValueOnce(throwError(() => refusal('common.concurrency_conflict')))
      .mockReturnValue(of(theirs));
    const { el, saveDays, checked, fields } = await open({
      calendarSettings: vi.fn(() => of(theirs)).mockReturnValueOnce(of(settings)),
      setSchoolDays,
    });
    await saveDays();
    expect(checked()).toEqual([false, true, false, false, false, false, false]);
    expect(fields()).toEqual(['1', '0']);
    expect(alertsIn(el)).toEqual(['definitions.errors.concurrency_conflict']);
    await saveDays();
    expect(setSchoolDays).toHaveBeenLastCalledWith('ruh', ['monday'], 12);
    expect(alertsIn(el)).toEqual([]);
  });

  it('says that the branch is inactive, and keeps what was typed', async () => {
    const inactive = () => throwError(() => refusal('organization.branch.inactive'));
    const { el, toggle, saveDays, saveLength, checked, fields } = await open({
      setSchoolDays: inactive,
      setSchoolDayLength: inactive,
    });
    await toggle(5);
    await saveDays();
    expect(alertsIn(el)).toEqual(['education.scheduling.errors.branch_inactive']);
    await saveLength('6', '15');
    expect(alertsIn(el)).toEqual(['education.scheduling.errors.branch_inactive']);
    expect(checked()[5]).toBe(true);
    expect(fields()).toEqual(['6', '15']);
  });

  it('shows what the API refuses at the field', async () => {
    const { el, saveDays, saveLength } = await open({
      setSchoolDays: () =>
        throwError(() => refusal('validation.failed', 400, 'days', 'validation.invalid')),
      setSchoolDayLength: () =>
        throwError(() => refusal('validation.failed', 400, 'minutes', 'validation.out_of_range')),
    });
    await saveDays();
    expect(alertsIn(el)).toEqual(['validation.invalid']);
    await saveLength('5', '0');
    expect(alertsIn(el)).toEqual(['validation.invalid', 'validation.out_of_range']);
  });

  it('runs one save at a time, as both share a version', async () => {
    const setSchoolDayLength = vi.fn();
    const { el, saveDays, saveLength } = await open({
      setSchoolDays: () => new Subject<CalendarSettings>(),
      setSchoolDayLength,
    });
    await saveDays();
    buttonIn(el, `${LENGTH}.save`)!.focus();
    expectFocusWaitsOn(`${LENGTH}.save`);
    await saveLength('5', '0');
    expect(setSchoolDayLength).not.toHaveBeenCalled();
  });
});
