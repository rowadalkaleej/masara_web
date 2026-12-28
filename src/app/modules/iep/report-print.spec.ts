import { TestBed } from '@angular/core/testing';
import { GuardianReport, ReportContent, ReportSkill } from './data-access/report-models';
import { openForGuardian } from './testing/open-my-iep';
import { arrivedAt } from './testing/page-actions';
import { guardianReport, ofFirstTerm, reportContent } from './testing/report-data';
import { words } from './testing/words';

const REPORT = '/api/v1/iep/my-children/s1/reports/r1';
const PAGE = '/my-children/s1/reports/r1/print';

async function open(content: ReportContent = reportContent, rest: Partial<GuardianReport> = {}) {
  const page = await openForGuardian(PAGE);
  page.http.expectOne(REPORT).flush({ ...guardianReport, content, ...rest });
  await page.render();
  const sheet = page.el.querySelector<HTMLElement>('app-printed-report')!;
  const rows = (part: string) =>
    [...sheet.querySelectorAll(`${part} tr`)].map((tr) => [...tr.children].map(words));
  return { ...page, sheet, rows };
}

describe('a printed progress report', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is a link on the letter, and opens the dialog of the browser when it is asked to', async () => {
    const printed = vi.fn();
    vi.stubGlobal('print', printed);
    const letter = await openForGuardian('/my-children/s1/reports/r1');
    letter.http.expectOne(REPORT).flush(guardianReport);
    await letter.render();
    const link = [...letter.el.querySelectorAll('a')].find((a) => words(a) === 'iep.print.print')!;
    expect(link.getAttribute('href')).toBe(PAGE);
    TestBed.resetTestingModule();

    const { el } = await open();
    // It can be read first.
    expect(printed).not.toHaveBeenCalled();
    el.querySelector<HTMLElement>('app-page-header button')!.click();
    expect(printed).toHaveBeenCalledTimes(1);
    expect(el.querySelector('app-page-header a')!.getAttribute('href')).toBe(
      '/my-children/s1/reports/r1',
    );
  });

  it('has the school, the child, the period and the message', async () => {
    const { sheet } = await open(reportContent, { ...ofFirstTerm, updatedOn: '2026-06-23' });
    expect(words(sheet.querySelector('.school'))).toBe('app.school');
    expect(words(sheet.querySelector('.what'))).toBe('iep.report.kinds.Term · Sara');
    expect(words(sheet.querySelector('h2'))).toBe('iep.report.headline.mastered.Female');
    expect(words(sheet.querySelector('app-report-period'))).toBe(
      'First term, 2025/2026 · 15/03/2026 – 15/06/2026 · iep.report.updatedOn',
    );
    expect(words(sheet.querySelector('app-supervisor-says'))).toContain('A good term. Keep on.');
  });

  it('has a row for each skill with its numbers in their units, the mastered ones first', async () => {
    const { rows } = await open();
    expect(rows('thead')).toEqual([
      [
        'iep.report.print.skill',
        'iep.report.numbers.start',
        'iep.report.numbers.now',
        'iep.report.numbers.target',
        'iep.report.print.status',
      ],
    ]);
    expect(rows('tbody')).toEqual([
      ['Asks for what she wants', '4 / 10', '8 / 10', '8 / 10', 'iep.report.words.Mastered'],
      ['Greets by herself', '4 / 10', '8 / 10', '8 / 10', 'iep.report.words.Mastered'],
      ['Names animals', '45%', '78.3%', '80%', 'iep.report.words.CloseToMastery'],
      [
        'Starts a task',
        '7 reminders',
        '3 reminders',
        '2 reminders',
        'iep.report.words.Progressing',
      ],
      ['Waits for her turn', '—', '—', '—', 'iep.report.others.NotStarted'],
      ['Writes her name', '—', '—', '—', 'iep.report.others.Stopped'],
    ]);
  });

  it('has the numbers and their headers at the end of the cell, and no header wraps', async () => {
    const { sheet } = await open();
    const styles = (cells: string) =>
      [...sheet.querySelectorAll(cells)].map((cell) => getComputedStyle(cell));
    const sides = ['start', 'end', 'end', 'end', 'start'];
    expect(styles('thead th').map((s) => s.textAlign)).toEqual(sides);
    expect(styles('tbody tr:first-child > *').map((s) => s.textAlign)).toEqual(sides);
    expect(new Set(styles('thead th').map((s) => s.whiteSpace))).toEqual(new Set(['nowrap']));
  });

  it('has the sessions in one line and what helps at home, and no chart and no button', async () => {
    const { sheet } = await open();
    expect(words(sheet.querySelector('.sessions'))).toBe(
      'iep.report.sessions.held · iep.report.sessions.notHeld (iep.report.sessions.reasons.StudentAbsent, iep.report.sessions.reasons.StaffAbsent) · iep.report.sessions.beingCompleted · iep.report.sessions.notRecorded',
    );
    expect(words(sheet.querySelector('.home'))).toBe(
      'iep.report.atHome.Female Ask her for three animals',
    );
    expect(sheet.querySelector('button, a, svg, app-objective-chart')).toBeNull();
  });

  it('calls the numbers of a Final report by the plan, and has the note on an older one', async () => {
    const older = { kind: 'Final', iepReopenedOn: '2026-06-21' } as const;
    const coming = await open(reportContent, { ...older, newFinalReportComes: true });
    expect(words(coming.sheet.querySelector('app-reopened-note'))).toBe(
      'iep.report.reopened.note iep.report.reopened.newOneComes',
    );
    TestBed.resetTestingModule();
    const { sheet, rows } = await open(reportContent, older);
    expect(rows('thead')[0].slice(1, 3)).toEqual([
      'iep.report.final.start',
      'iep.report.final.result',
    ]);
    expect(words(sheet.querySelector('app-reopened-note'))).toBe('iep.report.reopened.note');
  });

  it('leaves out what the letter leaves out, without a place where it would be', async () => {
    // Without the progress there are only the names and how it stands with them.
    const skills = reportContent.skills!.map(({ name, status }): ReportSkill => ({ name, status }));
    const first = await open({ ...reportContent, skills });
    expect(first.rows('thead')).toEqual([['iep.report.print.skill', 'iep.report.print.status']]);
    expect(first.rows('tbody').map((row) => row[1])).toEqual([
      'iep.report.words.Mastered',
      'iep.report.words.Mastered',
      'iep.report.print.InProgress',
      'iep.report.print.InProgress',
      'iep.report.others.NotStarted',
      'iep.report.others.Stopped',
    ]);
    TestBed.resetTestingModule();
    const { firstDay, lastDay, student, message } = reportContent;
    const { sheet } = await open({ firstDay, lastDay, student, message });
    expect(sheet.querySelector('table, .sessions, .home')).toBeNull();
  });

  it('is for one report: an older address leads to the newest version', async () => {
    const page = await openForGuardian('/my-children/s1/reports/r0/print');
    page.http.expectOne('/api/v1/iep/my-children/s1/reports/r0').flush(guardianReport);
    await arrivedAt(page, PAGE);
    page.http.expectNone(REPORT);
  });

  describe('gets smaller rows until it fits', () => {
    /** The height of an A4 sheet between its margins, in pixels of the browser. */
    const SHEET = 994;
    afterEach(() => vi.restoreAllMocks());

    /** A sheet that is so high at 11pt, and smaller with its letters. */
    async function sizeOf(heightAt11: number) {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        const size = parseFloat(this.style.getPropertyValue('--paper-size'));
        return size ? (heightAt11 * size) / 11 : 0;
      });
      const { sheet } = await open();
      return sheet.querySelector<HTMLElement>('.sheet')!.style.getPropertyValue('--paper-size');
    }

    it.each([
      ['a short report', 0.8 * SHEET, '11pt'],
      ['a long one', 1.1 * SHEET, '9pt'],
      ['one with 25 skills and a long message', 1.3 * SHEET, '8pt'],
      // Then it goes over two pages, and can be read again.
      ['one that is too long for one page', 1.6 * SHEET, '11pt'],
    ])('%s', async (_, height, size) => {
      expect(await sizeOf(height)).toBe(size);
    });
  });
});
