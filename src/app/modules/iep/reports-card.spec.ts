import { TestBed } from '@angular/core/testing';
import { monthsBefore } from './data-access/days';
import { HistoryItem, Iep } from './data-access/models';
import { ProgressReportSummary } from './data-access/report-models';
import {
  activated,
  completed,
  inProgress,
  objective,
  ready,
  sara,
  started,
  worked,
} from './testing/iep-data';
import { API, IEP, openPlan } from './testing/open-iep';
import { arrivedAt, choose, typeIn } from './testing/page-actions';
import { draftReport, publishedReport } from './testing/report-data';
import { words } from './testing/words';

const REPORTS = `${IEP}/reports`;
const listed: ProgressReportSummary = {
  id: 'r2',
  status: 'Draft',
  firstDay: '2026-03-15',
  lastDay: '2026-06-15',
  created: { by: sara, at: '2026-06-15T08:00:00Z' },
  publishedAt: null,
  discardedAt: null,
};

async function open(iep: Iep, list: ProgressReportSummary[] = [], history: HistoryItem[] = []) {
  const page = await openPlan(iep, history);
  page.http.expectOne(REPORTS).flush(list);
  await page.render();
  const card = page.el.querySelector<HTMLElement>('app-reports-card')!;
  return {
    ...page,
    card,
    day: (id: string) => card.querySelector<HTMLInputElement>(`#report-${id}-day`)!,
  };
}

describe('the progress reports on the page of an IEP', () => {
  it('are listed with their state, and a published one with who opened it', async () => {
    const page = await open(activated, [
      listed,
      { ...listed, id: 'r1', status: 'Published', publishedAt: '2026-06-16T08:00:00Z' },
      { ...listed, id: 'r0', status: 'Discarded', discardedAt: '2026-06-16T08:00:00Z' },
    ]);
    page.http.expectOne(`${API}/reports/r1`).flush(publishedReport);
    await page.render();
    const lines = [...page.card.querySelectorAll('li')];
    expect(lines.map((li) => li.querySelector('a')!.getAttribute('href'))).toEqual([
      '/iep/reports/r2',
      '/iep/reports/r1',
      '/iep/reports/r0',
    ]);
    expect(lines.map((li) => words(li.querySelector('app-tag')))).toEqual([
      'iep.report.statuses.Draft',
      'iep.report.statuses.Published',
      'iep.report.statuses.Discarded',
    ]);
    expect(lines.map((li) => words(li.querySelector('.openings')))).toEqual([
      '',
      'iep.reports.openedBy Ahmed',
      '',
    ]);
  });

  it('name a guardian whose account was erased since by what they were', async () => {
    const page = await open(activated, [{ ...listed, id: 'r1', status: 'Published' }]);
    const openings = [{ guardian: null, openedAt: '2026-06-17T08:00:00Z' }];
    page.http.expectOne(`${API}/reports/r1`).flush({ ...publishedReport, openings });
    await page.render();
    expect(words(page.card.querySelector('.openings'))).toBe(
      'iep.reports.openedBy common.formerGuardian',
    );
  });

  it('are listed also when nobody can tell who opened one', async () => {
    const page = await open(activated, [{ ...listed, id: 'r1', status: 'Published' }]);
    page.http
      .expectOne(`${API}/reports/r1`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(page.card.querySelectorAll('li a')).toHaveLength(1);
    expect(page.card.querySelector('.openings, app-load-failed')).toBeNull();
  });

  it('are made by a Supervisor, for the last three months of the IEP unless they choose others', async () => {
    const page = await open(activated);
    await page.click(page.button('iep.reports.create', page.card));
    // The IEP ended on 25/06, with seven days to finish the sessions.
    expect(page.day('last').value).toBe('2026-07-02');
    expect(page.day('first').value).toBe('2026-04-02');
    await page.type('#report-first-day', '2026-06-01');
    await page.type('#report-last-day', '2026-05-01');
    const send = () => page.click(page.card.querySelector<HTMLElement>('button[type=submit]'));
    await send();
    page.http.expectNone(REPORTS);
    expect(words(page.card.querySelector('[role=alert]'))).toBe('iep.reports.lastBeforeFirst');

    await page.type('#report-last-day', '2026-06-15');
    await send();
    const refused = page.http.expectOne(REPORTS);
    expect(refused.request.body).toEqual({ firstDay: '2026-06-01', lastDay: '2026-06-15' });
    refused.flush({ code: 'iep.reports.no_session' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush(activated);
    await page.render();
    expect(words(page.card.querySelector('[role=alert]'))).toBe('iep.errors.reports.no_session');
    expect(page.day('first').value).toBe('2026-06-01');

    await send();
    page.http.expectOne(REPORTS).flush(draftReport);
    await arrivedAt(page, '/iep/reports/r1');
    // Nothing was left that the page had to ask about.
    expect(page.asked).toHaveLength(0);
  });

  it('can be made of a Completed IEP, up to the day it ended', async () => {
    const page = await open(completed);
    await page.click(page.button('iep.reports.create', page.card));
    expect(page.day('last').value).toBe('2026-06-01');
    // It goes back to its start and not further.
    expect(page.day('first').value).toBe('2026-03-12');
  });

  it('are only read by who does not supervise', async () => {
    const guardianView = { ...activated.guardianView!, canChange: false };
    const page = await open({ ...activated, guardianView });
    expect(page.card.querySelector('button')).toBeNull();
    expect(words(page.card)).toContain('iep.reports.empty');
  });

  it('are not there on a Draft', async () => {
    const page = await openPlan({ ...started, canActivate: false }, [], undefined, ready);
    expect(page.el.querySelector('app-reports-card')).toBeNull();
  });

  it('were opened by a former guardian in the history, and by the system nothing else changes', async () => {
    const line = { by: null, at: '2026-06-16T08:00:00Z', changes: [] };
    const page = await open(
      activated,
      [],
      [
        { ...line, id: 'h1', kind: 'ReportOpened' },
        { ...line, id: 'h2', kind: 'Completed' },
      ],
    );
    const by = [...page.el.querySelectorAll('app-history-card li .muted')].map(words);
    expect(by).toEqual([
      expect.stringMatching(/^common\.formerGuardian ·/),
      expect.stringMatching(/^iep\.history\.bySystem ·/),
    ]);
  });

  it('are in the history by their period', async () => {
    const period = { value: '2026-03-15/2026-06-15', ar: null, en: null };
    const page = await open(
      activated,
      [],
      [
        {
          id: 'h1',
          kind: 'ReportPublished',
          by: sara,
          at: '2026-06-16T08:00:00Z',
          changes: [{ field: 'reportPeriod', before: null, after: period, of: null }],
        },
      ],
    );
    expect(words(page.el.querySelector('app-history-card li'))).toMatch(
      /ReportPublished.*reportPeriod: 15\/03\/2026 – 15\/06\/2026$/,
    );
  });
});

it.each([
  ['2026-12-28', '2026-09-28'],
  ['2026-05-31', '2026-02-28'],
  ['2027-01-15', '2026-10-15'],
])('three months before %s are %s', (day, before) => {
  expect(monthsBefore(day, 3)).toBe(before);
});

describe('another target on an Active IEP', () => {
  const O1 = `${IEP}/objectives/o1`;
  const reason = () => document.querySelector('#target-reason-o1');
  async function edit(iep: Iep) {
    const page = await openPlan({ ...iep, skillServices: [], canAddObjective: false });
    const item = page.el.querySelector('app-objective-item')!;
    await page.click(page.button('iep.edit', item));
    return { ...page, item, save: () => page.click(page.button('common.save', item)) };
  }

  it('needs a reason, which the guardians read', async () => {
    const page = await edit(inProgress(worked));
    expect(reason()).toBeNull();
    await typeIn(page, 'target-o1', '9');
    expect(words(page.item.querySelector('.reason'))).toContain('iep.actions.reasonToGuardians');
    await page.save();
    page.http.expectNone(O1);
    expect(words(page.item.querySelector('.reason [role=alert]'))).toBe('validation.required');
    await typeIn(page, 'target-reason-o1', ' Faster than expected ');
    await page.save();
    const { body } = page.http.expectOne(O1).request;
    expect(body).toMatchObject({ objective: { target: 9 }, reason: 'Faster than expected' });
  });

  it('needs none when the target is as it was, or in another measure', async () => {
    const page = await edit(inProgress(worked));
    await typeIn(page, 'target-o1', '9');
    await typeIn(page, 'target-reason-o1', 'Faster than expected');
    await typeIn(page, 'target-o1', '10');
    expect(reason()).toBeNull();
    await choose(page, 'type-o1', 'iep.measurementTypes.PercentCorrect');
    await typeIn(page, 'target-o1', '80');
    expect(reason()).toBeNull();
    await page.save();
    expect(page.http.expectOne(O1).request.body).not.toHaveProperty('reason');
  });

  it('needs none on a Draft', async () => {
    const page = await edit({ ...inProgress(objective), status: 'Draft', startDate: null });
    await typeIn(page, 'target-o1', '9');
    expect(reason()).toBeNull();
  });
});

it.each(['stop', 'master'])(
  'the form to %s an objective says that the guardians read the reason',
  async (action) => {
    TestBed.resetTestingModule();
    const page = await openPlan(inProgress({ ...worked, canStop: true, canMaster: true }));
    const item = page.el.querySelector('app-objective-item')!;
    await page.click(page.button(`iep.actions.${action}.open`, item));
    expect(words(item.querySelector('form'))).toContain('iep.actions.reasonToGuardians');
  },
);
