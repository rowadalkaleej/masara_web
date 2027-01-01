import { render } from '../feature-scheduling/testing';
import { AcademicYearDetails, TermItem } from '../data-access/models';
import { TermDialog, YearDialog } from './calendar-dialogs';

const dates = { startDate: '2026-08-30', endDate: '2027-06-24' };
const year = {
  ...{ id: 'y1', nameAr: 'عام 1448', nameEn: 'Year 1448', status: 'Active', version: 1 },
  ...{ ...dates, terms: [] },
} as unknown as AcademicYearDetails;
const term = {
  ...{ id: 't1', nameAr: 'الفصل الأول', nameEn: 'First term', sequence: 1, kind: 'Regular' },
  ...{ ...dates, status: 'Current' },
} as unknown as TermItem;
const inYear = { yearStart: dates.startDate, yearEnd: dates.endDate, nextSequence: 1 };

describe('the title of a dialog of the calendar says what it is about', () => {
  it.each([
    ['education.years.new', YearDialog, {}],
    ['education.years.edit · Year 1448', YearDialog, { year }],
    ['education.terms.new', TermDialog, inYear],
    ['education.terms.edit · First term', TermDialog, { ...inYear, term }],
  ])('%s', async (title, dialog, data) => {
    const { el } = await render<unknown>(dialog, { data });
    const shown = el.querySelector('[mat-dialog-title]')!;
    expect(shown.textContent.replace(/\s+/g, ' ').trim()).toBe(title);
  });
});
