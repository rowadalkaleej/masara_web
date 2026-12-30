import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { EMPTY } from 'rxjs';
import { GuardianReport, ReportContent } from './data-access/report-models';
import { IEP_MY_CHILD_CARDS } from './iep.extensions';
import { drawnAt } from './testing/drawing-width';
import { childIeps, openForGuardian, openMyIep } from './testing/open-my-iep';
import { arrivedAt } from './testing/page-actions';
import { firstVersion, guardianReport, ofFirstTerm, reportContent } from './testing/report-data';
import { words } from './testing/words';

const REPORT = '/api/v1/iep/my-children/s1/reports/r1';
const PAGE = '/my-children/s1/reports/r1';

async function open(
  content: ReportContent = reportContent,
  url = PAGE,
  rest: Partial<GuardianReport> = {},
) {
  // The chart takes the width of a phone.
  drawnAt(360);
  const page = await openForGuardian(url);
  page.http.expectOne(REPORT).flush({ ...guardianReport, content, ...rest });
  await page.render();
  const row = (name: string) =>
    [...page.el.querySelectorAll<HTMLAnchorElement>('section a')].find((a) =>
      a.textContent!.includes(name),
    )!;
  return {
    ...page,
    row,
    /** Taps a skill, or a button. */
    tap: async (target: HTMLElement) => {
      target.click();
      await page.render();
    },
  };
}
const headings = (el: Element) => [...el.querySelectorAll('h2, section h3, summary')].map(words);

/** The pages above this one, as its header names them. */
const pagesAbove = (el: Element) =>
  [...el.querySelectorAll('app-page-header nav a')].map((a) => [
    a.textContent!.trim(),
    a.getAttribute('href'),
  ]);

describe('the letter of a progress report', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stands under the page of the child', async () => {
    const { el } = await open();
    expect(pagesAbove(el)).toEqual([
      ['nav.myChildren', '/my-children'],
      ['Sara', '/my-children/s1'],
    ]);
  });

  it('has its parts in the order in which they are read', async () => {
    const { el } = await open();
    expect(headings(el)).toEqual([
      'iep.report.headline.mastered.Female',
      'iep.report.canDo.Female',
      'iep.report.workingOn.Female',
      'iep.report.atHome.Female',
      'iep.report.more.both',
    ]);
    expect(words(el.querySelector('.period'))).toBe('15/03/2026 – 15/06/2026');
    const message = el.querySelector('.message .text')!;
    expect(message.textContent!.trim()).toBe('A good term.\nKeep on.');
    expect(words(el.querySelector('.atHome li'))).toContain('Ask her for three animals');
  });

  it('has one line for each skill, with its bar and its word', async () => {
    const { el, row } = await open();
    const lines = (part: string) =>
      [...el.querySelectorAll(`.${part} li`)].map((li) => [
        words(li.querySelector('bdi')),
        li.querySelectorAll('.bar .filled').length,
        words(li.querySelector('.word')),
      ]);
    expect(lines('canDo')).toEqual([
      ['Asks for what she wants', 5, 'iep.report.words.Mastered'],
      ['Greets by herself', 5, 'iep.report.words.Mastered'],
    ]);
    expect(lines('workingOn')).toEqual([
      ['Names animals', 4, 'iep.report.words.CloseToMastery'],
      ['Starts a task', 0, 'iep.report.words.Progressing'],
    ]);
    // The bar says all of it, so its word is not read twice. Without a bar the word is read.
    expect(row('Names animals').querySelector('.bar')!.getAttribute('role')).toBe('img');
    expect(row('Names animals').querySelector('.word')!.getAttribute('aria-hidden')).toBe('true');
    expect(row('Starts a task').querySelector('.word')!.hasAttribute('aria-hidden')).toBe(false);
  });

  it('folds away the sessions, what was not started, and what was stopped with the reason', async () => {
    const { el } = await open();
    const more = el.querySelector('details')!;
    expect(more.open).toBe(false);
    expect([...more.querySelectorAll('.sessions > li')].map((li) => words(li))).toEqual([
      'iep.report.sessions.held',
      expect.stringMatching(/notHeld .*StudentAbsent .*StaffAbsent/),
      'iep.report.sessions.beingCompleted',
      'iep.report.sessions.notRecorded',
    ]);
    expect([...more.querySelectorAll('.other')].map(words)).toEqual([
      'Waits for her turn iep.report.others.NotStarted',
      'Writes her name iep.report.changes.Stopped First the skills before writing',
    ]);
  });

  it('says all that changed of a skill that is not started or stopped, and why', async () => {
    const [waits, writes] = [reportContent.skills![2], reportContent.skills![4]];
    const target = { kind: 'TargetChanged', date: '2026-04-01', from: 5, to: 8 } as const;
    const { el } = await open({
      ...reportContent,
      skills: [
        { ...waits, changes: [{ ...target, reason: 'Ready for more' }] },
        {
          ...writes,
          changes: [target, { kind: 'Reopened', date: '2026-04-02' }, ...writes.changes!],
        },
        // Without the progress only its status is known.
        { ...writes, changes: undefined },
      ],
    });
    expect([...el.querySelectorAll('.other')].map(words)).toEqual([
      'Waits for her turn iep.report.others.NotStarted iep.report.changes.TargetMoved Ready for more',
      'Writes her name iep.report.changes.TargetMoved iep.report.changes.Reopened iep.report.changes.Stopped First the skills before writing',
      'Writes her name iep.report.others.Stopped',
    ]);
  });

  it('leaves out what is hidden, and says nothing about it', async () => {
    // Without the progress there are the names, and what the Supervisor says of them.
    const names = reportContent.skills!.map(({ name, status, comment }) => ({
      ...{ name, status },
      ...(comment && { comment }),
    }));
    const first = await open({ ...reportContent, skills: names });
    expect(first.el.querySelector('app-skill-steps')).toBeNull();
    expect(first.row('Names animals')).toBeDefined();
    expect(first.row('Starts a task')).toBeUndefined();
    expect(words(first.el)).toContain('Starts a task');
    TestBed.resetTestingModule();

    const { firstDay, lastDay, student, message } = reportContent;
    const { el } = await open({ firstDay, lastDay, student, message });
    expect(headings(el)).toEqual(['iep.report.headline.plain']);
    expect(el.querySelector('details, section')).toBeNull();
  });

  it.each([
    [{ masteredInPeriod: 1, workingOn: 3 }, 'mastered'],
    [{ masteredInPeriod: 0, workingOn: 3 }, 'workingOn'],
  ])('has a headline of %o', async (headline, key) => {
    const { el } = await open({ ...reportContent, headline });
    expect(headings(el)[0]).toBe(`iep.report.headline.${key}.Female`);
  });

  it('speaks of the child when nobody knows whether it is a boy or a girl', async () => {
    const student = { ...reportContent.student, gender: null };
    const { el } = await open({ ...reportContent, student });
    expect(headings(el).slice(0, 2)).toEqual([
      'iep.report.headline.mastered.Unknown',
      'iep.report.canDo.Unknown',
    ]);
  });

  it('has one button to ask the Supervisor: to the discussion, or to the first message', async () => {
    const first = await open();
    const ask = (el: Element) => el.querySelector('.foot a')!.getAttribute('href');
    expect(ask(first.el)).toBe('/conversations/report-discussion?reportId=r1&studentId=s1');
    TestBed.resetTestingModule();
    const second = await open(reportContent, PAGE, { discussionId: 'c1' });
    expect(ask(second.el)).toBe('/conversations/c1');
  });

  it('is no longer counted in the menu once it is opened', async () => {
    const page = await openForGuardian(PAGE);
    const load = vi.fn(() => EMPTY);
    TestBed.inject(NavBadgesService).register(load);
    // Fresh counts are read again all the same.
    TestBed.inject(NavBadgesService).set({ '/my-children': 1 });
    expect(load).not.toHaveBeenCalled();
    page.http.expectOne(REPORT).flush(guardianReport);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('says that it is not there, and otherwise lets them try again', async () => {
    const page = await openForGuardian(PAGE);
    page.http.expectOne(REPORT).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.render();
    page.http.expectOne(REPORT).flush(null, { status: 404, statusText: 'Not found' });
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.report.notFound');
    expect(page.el.querySelector('app-load-failed')).toBeNull();
  });

  it('says which term it is about, and when it was updated', async () => {
    const { el } = await open(reportContent, PAGE, { ...ofFirstTerm, updatedOn: '2026-06-23' });
    expect(words(el.querySelector('h1'))).toBe('iep.report.kinds.Term');
    expect(words(el.querySelector('.period'))).toBe(
      'First term, 2025/2026 · 15/03/2026 – 15/06/2026 · iep.report.updatedOn',
    );
  });

  it.each([
    [true, 'iep.report.reopened.note iep.report.reopened.newOneComes'],
    [false, 'iep.report.reopened.note'],
  ])(
    'has the note on top when the plan was reopened after it, and a new one comes: %s',
    async (newFinalReportComes, note) => {
      const about = { kind: 'Final', iepReopenedOn: '2026-06-21', newFinalReportComes } as const;
      const { el } = await open(reportContent, PAGE, about);
      const letter = el.querySelector('app-report-letter')!;
      expect(words(letter.firstElementChild)).toBe(note);
    },
  );

  it('changes an older address to the one of the newest version, without a step in Back', async () => {
    const page = await openForGuardian('/my-children/s1/iep');
    await page.router.navigateByUrl('/my-children/s1/reports/r0?skill=0');
    await page.render();
    const before = history.length;
    page.http.expectOne('/api/v1/iep/my-children/s1/reports/r0').flush(guardianReport);
    await arrivedAt(page, PAGE);
    expect(history.length).toBe(before);
    // It is there already, and is not read twice. The skills can have another order now, so the letter is shown.
    page.http.expectNone(REPORT);
    expect(page.el.querySelector('.headline')).not.toBeNull();
    expect(page.el.querySelector('.foot a')!.getAttribute('href')).toContain('reportId=r1');
  });
});

describe('a Final report', () => {
  afterEach(() => vi.unstubAllGlobals());
  const final = { kind: 'Final' } as const;
  const carrying = (carriesOver?: boolean): ReportContent => ({
    ...reportContent,
    skills: reportContent.skills!.map((skill, i) =>
      carriesOver === undefined ? skill : { ...skill, carriesOver: i === 0 && carriesOver },
    ),
  });

  it('tells what became of the whole plan, each skill from its start to its result', async () => {
    const { el } = await open(reportContent, PAGE, final);
    expect(words(el.querySelector('h1'))).toBe('iep.report.kinds.Final');
    expect(headings(el)).toEqual([
      'iep.report.final.mastered.Female',
      'iep.report.canDo.Female',
      'iep.report.final.workedOn',
      'iep.report.atHome.Female',
      'iep.report.more.both',
    ]);
    // The four that are worked on or mastered. In another report the numbers are a tap away.
    expect(el.querySelectorAll('.from-to')).toHaveLength(4);
    TestBed.resetTestingModule();
    expect((await open()).el.querySelector('.from-to')).toBeNull();
  });

  it('says that a skill that was not started was not, and nothing of "yet"', async () => {
    const { el } = await open(reportContent, PAGE, final);
    expect(words(el.querySelector('.other'))).toBe(
      'Waits for her turn iep.report.final.NotStarted',
    );
  });

  it('names what goes on in the next plan, and says nothing of it when nobody knows', async () => {
    const { el } = await open(carrying(true), PAGE, final);
    expect([...el.querySelectorAll('.carriesOver li')].map(words)).toEqual(['Names animals']);
    for (const content of [carrying(false), carrying()]) {
      TestBed.resetTestingModule();
      const other = await open(content, PAGE, final);
      expect(other.el.querySelector('.carriesOver')).toBeNull();
    }
  });

  it('has the start of the plan and the result among the numbers of a skill', async () => {
    const { el } = await open(reportContent, `${PAGE}?skill=0`, final);
    expect([...el.querySelectorAll('.numbers > div')].map(words)).toEqual([
      'iep.report.final.start 45%',
      'iep.report.final.result 78.3%',
      'iep.report.numbers.target 80%',
    ]);
    // It is the first of the numbers already.
    expect(el.querySelector('.baseline')).toBeNull();
  });
});

describe('a skill of a progress report', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens with a tap, and the back button of the phone leads to its line in the letter', async () => {
    const page = await open();
    // As the app does at its start.
    page.router.setUpLocationChangeListener();
    await page.tap(page.row('Names animals'));
    expect(page.router.url).toBe(`${PAGE}?skill=0`);
    const title = page.el.querySelector('app-report-skill h2');
    expect(words(title)).toBe('Names animals');
    expect(document.activeElement).toBe(title);
    expect(page.el.querySelector('app-report-letter')).toBeNull();

    TestBed.inject(Location).back();
    await arrivedAt(page, PAGE);
    await page.render();
    expect(document.activeElement).toBe(page.row('Names animals'));

    // Its own button does the same.
    await page.tap(page.row('Starts a task'));
    await page.tap(page.el.querySelector<HTMLElement>('.back')!);
    await arrivedAt(page, PAGE);
    await page.render();
    expect(document.activeElement).toBe(page.row('Starts a task'));
    // The report is read once.
    page.http.expectNone(REPORT);
  });

  it('has the three numbers, the baseline, the chart, what changed and the comment', async () => {
    const { el } = await open(reportContent, `${PAGE}?skill=0`);
    const skill = el.querySelector('app-report-skill')!;
    expect([...skill.querySelectorAll('.numbers > div')].map(words)).toEqual([
      'iep.report.numbers.start 45%',
      'iep.report.numbers.now 78.3%',
      'iep.report.numbers.target 80%',
    ]);
    expect(words(skill.querySelector('.measure'))).toBe('iep.report.measure.PercentCorrect');
    expect(words(skill.querySelector('.baseline'))).toBe('iep.report.baselineOn');
    // The chart has the results and the target, and nothing else.
    expect(skill.querySelectorAll('svg[role=group] .point')).toHaveLength(3);
    expect(skill.querySelectorAll('svg[role=group] .level')).toHaveLength(1);
    expect(skill.querySelectorAll('.legend li')).toHaveLength(2);
    expect(skill.querySelectorAll('thead th')).toHaveLength(2);
    // Without a reason nothing says that one is missing.
    expect([...skill.querySelectorAll('.changes li')].map(words)).toEqual([
      'iep.report.changes.TargetMoved',
      'iep.report.changes.TargetMoved Faster than expected',
    ]);
    expect(words(skill.querySelector('app-supervisor-says'))).toContain(
      'Name them in the story too',
    );
  });

  it('says why it was mastered, and what the follow-up check said', async () => {
    const { el } = await open(reportContent, `${PAGE}?skill=1`);
    expect([...el.querySelectorAll('.changes li')].map(words)).toEqual([
      'iep.report.changes.Mastered Asks at home too',
      'iep.report.check.Holding',
    ]);
    expect(words(el.querySelector('.baseline'))).toBe('iep.report.baseline');
  });

  it('says when lower is better, and has no baseline without one', async () => {
    const { el } = await open(reportContent, `${PAGE}?skill=3`);
    expect(words(el.querySelector('.measure'))).toBe(
      'iep.report.measure.Quantity iep.report.lowerIsBetter',
    );
    expect(el.querySelector('.baseline, .bar')).toBeNull();
  });

  it.each(['2', '9', 'x', ''])('is not there for ?skill=%s, so the letter is shown', async (at) => {
    const { el } = await open(reportContent, `${PAGE}?skill=${at}`);
    expect(el.querySelector('app-report-letter')).not.toBeNull();
  });
});

describe('the progress reports on the page of the IEP of a child', () => {
  const LIST = '/api/v1/iep/my-children/s1/reports';
  const days = { ...firstVersion, firstDay: '2026-03-15', lastDay: '2026-06-15', publishedAt: '' };

  it('say what kind they are, that one is an older version, and that one was updated', async () => {
    const page = await openMyIep();
    page.http.expectOne(LIST).flush([
      { ...days, ...ofFirstTerm, id: 'r4', isOpened: false, updatedOn: '2026-06-23' },
      { ...days, id: 'r3', isOpened: true, updatedOn: '2026-06-23' },
      { ...days, kind: 'Final', id: 'r2', isOpened: true, iepReopenedOn: '2026-06-21' },
    ]);
    await page.answer(childIeps);
    expect([...page.el.querySelectorAll('app-my-reports li')].map(words)).toEqual([
      // Not opened since: that says more than the day.
      'iep.reports.titles.Term iep.reports.updated',
      'iep.reports.titles.OnDemand iep.report.updatedOn',
      'iep.reports.titles.Final iep.reports.olderVersion',
    ]);
  });

  it('are links, in the order of the API, with a mark on one that is new', async () => {
    const page = await openMyIep();
    page.http.expectOne(LIST).flush([
      { ...days, id: 'r2', isOpened: false },
      { ...days, id: 'r1', isOpened: true },
    ]);
    await page.answer(childIeps);
    const lines = [...page.el.querySelectorAll('app-my-reports li')];
    expect(lines.map((li) => li.querySelector('a')!.getAttribute('href'))).toEqual([
      '/my-children/s1/reports/r2',
      '/my-children/s1/reports/r1',
    ]);
    expect(lines.map((li) => !!li.querySelector('app-tag'))).toEqual([true, false]);
  });

  it('are where the message about a withdrawn report leads', async () => {
    const page = await openMyIep('#reports');
    page.http.expectOne(LIST).flush([{ ...days, id: 'r1', isOpened: true }]);
    await page.answer(childIeps);
    expect(words(document.activeElement)).toBe('iep.reports.ofChild');
  });

  it('are not mentioned when there is none', async () => {
    const page = await openMyIep();
    page.http.expectOne(LIST).flush([]);
    await page.answer(childIeps);
    expect(words(page.el.querySelector('app-my-reports'))).toBe('');
  });

  it('can be asked for on the page of the child only, also when there is none yet', async () => {
    const page = await openMyIep();
    page.http.expectOne(LIST).flush([{ ...days, id: 'r1', isOpened: true }]);
    await page.answer(childIeps);
    expect(page.el.querySelector('app-my-reports button')).toBeNull();

    const card = TestBed.createComponent(await IEP_MY_CHILD_CARDS[1].load());
    card.componentRef.setInput('studentId', 's1');
    card.detectChanges();
    page.http.expectOne(LIST).flush([]);
    card.detectChanges();
    const el = card.nativeElement as HTMLElement;
    expect(words(el)).toBe('iep.reports.ofChild iep.reports.request.ask iep.reports.request.none');
    el.querySelector('button')!.click();
    await vi.waitFor(() => expect(document.querySelector('app-ask-for-report')).not.toBeNull());
  });
});
