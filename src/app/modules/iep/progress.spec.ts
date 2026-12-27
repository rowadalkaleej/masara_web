import { ObjectiveChartData } from './data-access/progress-models';
import { Iep, IepObjective } from './data-access/models';
import { drawnAt } from './testing/drawing-width';
import {
  chartOfWorked,
  completed,
  inProgress,
  objective,
  readOnly,
  started,
  worked,
} from './testing/iep-data';
import { IEP, openPlan } from './testing/open-iep';
import { Opened, dialog, dialogGone, typeIn } from './testing/page-actions';

const T = 'iep.progress';
const CHART = `${IEP}/objectives/o1/chart`;
/** Without the marks that keep a value in its place in a sentence. */
const plain = (text: string | null | undefined) =>
  (text ?? '')
    .replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
/** Each text apart, as they stand on the page. */
const words = (el: Element | null | undefined): string => {
  if (!el) return '';
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  while (texts.nextNode()) found.push(texts.currentNode.textContent!);
  return plain(found.join(' '));
};
const item = (p: Opened) => p.el.querySelector<HTMLElement>('app-objective-item')!;
const progressOf = (p: Opened) => words(item(p).querySelector('app-objective-progress'));

describe('the progress of an objective', () => {
  it('is its percent, and always the latest result with its date beside it', async () => {
    const page = await openPlan(inProgress(worked));
    expect(words(item(page).querySelector('.marks'))).toBe('iep.objectives.statuses.InProgress');
    expect(progressOf(page)).toBe(
      `${T}.percent 58.3% ${T}.latest 8 / 10 · 09/04/2026 ${T}.basedOn.other 2`,
    );
    expect(item(page).querySelector('.bar span')!.getAttribute('style')).toContain('58.3%');
  });

  const latest = { value: 66.67, date: '2026-04-09' };
  const percentCorrect = { measurementType: 'PercentCorrect', minimumAttempts: 5 } as const;
  it.each<{ of: string; extra: Partial<IepObjective>; shown: string }>([
    {
      of: 'three sessions, which it does not say',
      extra: { progress: { ...worked.progress!, percent: 50, basedOn: 3 } },
      shown: `${T}.percent 50% ${T}.latest 8 / 10 · 09/04/2026`,
    },
    {
      of: 'an objective without a baseline: the latest result alone',
      extra: {
        ...percentCorrect,
        baseline: null,
        progress: { percent: null, basedOn: 2, latest, hasResults: true },
      },
      shown: `${T}.latest 66.7% · 09/04/2026`,
    },
    {
      of: 'sessions that all had too few attempts',
      extra: { ...percentCorrect, progress: { percent: 0, basedOn: 0, latest, hasResults: true } },
      shown: `${T}.percent 0% ${T}.latest 66.7% · 09/04/2026 ${T}.noneCounts`,
    },
    {
      of: 'one that is not started: its label alone',
      extra: {
        status: 'NotStarted',
        progress: { percent: 0, basedOn: 0, latest: null, hasResults: false },
      },
      shown: '',
    },
  ])('of $of', async ({ extra, shown }) => {
    const page = await openPlan(inProgress({ ...worked, ...extra }));
    expect(progressOf(page)).toBe(shown);
    expect(!!page.button('iep.chart.open', item(page))).toBe(shown !== '');
  });

  it('says that the rule is met to who may not confirm it, without a button for that', async () => {
    const page = await openPlan(readOnly(inProgress({ ...worked, status: 'RuleMet' })));
    expect(words(item(page))).toContain('iep.objectives.statuses.RuleMet');
    expect(words(item(page))).toContain(`${T}.ruleMet`);
    expect([...item(page).querySelectorAll('button')].map(words)).toEqual([
      'iep.chart.open Reads ten words',
    ]);
  });

  it('asks nobody to confirm the rule once the IEP ended', async () => {
    const { academicServices } = readOnly(inProgress({ ...worked, status: 'RuleMet' }));
    const page = await openPlan({ ...completed, academicServices });
    expect(words(item(page))).toContain('iep.objectives.statuses.RuleMet');
    expect(words(item(page))).not.toContain(`${T}.ruleMet`);
  });

  it('is that of the answer once a Supervisor corrected the baseline, with a reason', async () => {
    const page = await openPlan(inProgress(worked));
    await page.click(page.button('iep.actions.baseline.open', item(page)));
    const send = () => page.click(page.button('iep.actions.baseline.send', item(page)));
    await typeIn(page, 'baseline-o1', '7');
    await send();
    page.http.expectNone(`${IEP}/objectives/o1/baseline`);
    expect(words(item(page))).toContain('validation.required');
    await typeIn(page, 'reason-o1', 'Counted again');
    await send();
    const put = page.http.expectOne(`${IEP}/objectives/o1/baseline`);
    expect(put.request.body).toEqual({
      baseline: 7,
      baselineOn: '2026-03-02',
      reason: 'Counted again',
    });
    put.flush(
      inProgress({
        ...worked,
        baseline: 7,
        status: 'RuleMet',
        progress: { ...worked.progress!, percent: 16.7 },
      }),
    );
    await page.render();
    expect(progressOf(page)).toContain('16.7%');
    expect(words(item(page))).toContain('iep.objectives.statuses.RuleMet');
  });
});

describe('the progress of a goal and of the IEP', () => {
  it('is the average and how many are mastered, a line each', async () => {
    const page = await openPlan(inProgress(worked));
    expect(words(page.el.querySelector('.goal app-progress-average'))).toBe(
      `${T}.average 58.3% · ${T}.mastered 1 2`,
    );
    expect(words(page.el.querySelector('.facts app-progress-average'))).toBe(
      `${T}.average 41.7% · ${T}.mastered 3 5`,
    );
  });

  const nothing = { percent: null, mastered: 0, of: 0 };
  it.each<{ when: string; iep: Iep }>([
    { when: 'on a Draft', iep: started },
    { when: 'when no objective counts', iep: { ...inProgress(objective), progress: nothing } },
  ])('is not there $when', async ({ iep }) => {
    const page = await openPlan(iep);
    expect(words(page.el.querySelector('.facts'))).not.toContain(T);
  });
});

describe('the chart of an objective', () => {
  beforeEach(() => drawnAt(600));
  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  async function openChart(data: Partial<ObjectiveChartData> = {}) {
    const page = await openPlan(readOnly(inProgress(worked)));
    page.http.expectNone(CHART);
    await page.click(page.button('iep.chart.open', item(page)));
    page.http.expectOne(CHART).flush({ ...chartOfWorked, ...data });
    await page.render();
    // The dialog takes the focus once it has opened. Later it would take it from a point.
    await vi.waitFor(() => expect(dialog()!.contains(document.activeElement)).toBe(true));
    return page;
  }
  const drawing = () => dialog()!.querySelector('svg')!;
  /** The results that are drawn with this shape. */
  const drawnAs = (shape: 'circle' | 'polygon') =>
    [...drawing().querySelectorAll<SVGElement>('.point[role=img]')].filter((p) =>
      p.querySelector(shape),
    );
  const circles = () => drawnAs('circle');
  /** Of a result, where its shape stands. */
  const at = (el: Element, name: string) =>
    Number((el.matches('.point') ? el.firstElementChild! : el).getAttribute(name));
  const said = () => words(dialog()!.querySelector('.said'));

  it('is read when it is opened, under the name of the objective', async () => {
    await openChart();
    expect(words(dialog()!.querySelector('h2'))).toBe('iep.chart.title');
    expect(words(dialog())).toContain('Reads ten words');
  });

  it('runs from left to right in either language, with one line through all results', async () => {
    await openChart();
    expect(drawing().closest('[dir]')!.getAttribute('dir')).toBe('ltr');
    const [first, second, third] = circles();
    expect(at(first, 'cx')).toBeLessThan(at(second, 'cx'));
    // Two sessions of one day stand beside each other.
    expect(at(third, 'cx') - at(second, 'cx')).toBeGreaterThanOrEqual(8);
    expect(at(third, 'cy')).toBeLessThan(at(first, 'cy'));
    expect(drawing().querySelectorAll('polyline.results')).toHaveLength(1);
  });

  it('names the baseline and the target at the end of their straight lines', async () => {
    await openChart();
    const lines = [...drawing().querySelectorAll('line.level')];
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(at(line, 'y1')).toBe(at(line, 'y2'));
    const names = [...drawing().querySelectorAll('text.end')];
    expect(names.map(words)).toEqual(['iep.objectives.target', 'iep.objectives.baseline']);
    for (const name of drawing().querySelectorAll('.end tspan'))
      expect(at(name, 'x')).toBeGreaterThan(at(lines[0], 'x2'));
  });

  it('draws no line for a baseline or a target that is not known', async () => {
    await openChart({ baseline: null, target: null });
    expect(drawing().querySelectorAll('line.level, text.end')).toHaveLength(0);
  });

  it('marks the days on which something changed, with a number that a list explains', async () => {
    await openChart();
    expect([...drawing().querySelectorAll('.mark text')].map(words)).toEqual(['1', '2']);
    const list = [...dialog()!.querySelectorAll('.changes li')].map(words);
    expect(list).toEqual([
      '05/04/2026 iep.chart.changes.Target 10 / 10 iep.chart.changes.MasteryRule iep.masteryRule',
      '08/04/2026 iep.chart.changes.Baseline 4 / 10',
    ]);
  });

  it('has a hollow point for a session below the minimum, and a legend that says so', async () => {
    await openChart();
    expect(circles().map((c) => c.classList.contains('hollow'))).toEqual([false, true, false]);
    expect(words(dialog()!.querySelector('.legend'))).toContain('iep.chart.belowMinimum');
  });

  it('says nothing about a minimum when no session was below it', async () => {
    const points = chartOfWorked.points.filter((p) => !p.belowMinimum);
    await openChart({ points });
    expect(words(dialog())).not.toContain('iep.chart.belowMinimum');
  });

  it('says the date and the value of a point on focus, hover and tap', async () => {
    const page = await openChart();
    // Before that it is the latest one.
    expect(said()).toBe('09/04/2026: 8 / 10');
    circles()[1].dispatchEvent(new Event('focus'));
    await page.render();
    expect(said()).toBe('09/04/2026: 6 / 10 · iep.chart.belowMinimum');
    for (const type of ['pointerdown', 'pointermove']) {
      circles()[2].dispatchEvent(new Event('focus'));
      const clientX = at(circles()[0], 'cx') + 3;
      drawing().dispatchEvent(new MouseEvent(type, { clientX, bubbles: true }));
      await page.render();
      expect(said()).toBe('02/04/2026: 5 / 10');
    }
    expect(plain(circles()[0].getAttribute('aria-label'))).toBe('02/04/2026: 5 / 10');
  });

  it('is one stop for the keyboard, and the arrows go from point to point', async () => {
    const page = await openChart();
    const stops = () => circles().map((c) => c.getAttribute('tabindex'));
    expect(stops()).toEqual(['-1', '-1', '0']);
    circles()[2].focus();
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await page.render();
      return circles().indexOf(document.activeElement as unknown as SVGElement);
    };
    expect(await press('ArrowLeft')).toBe(1);
    expect(stops()).toEqual(['-1', '0', '-1']);
    expect(await press('Home')).toBe(0);
    expect(await press('ArrowLeft')).toBe(0);
    expect(await press('ArrowRight')).toBe(1);
    expect(await press('End')).toBe(2);
  });

  it('is a table too, always for a screen reader and by a button for everyone', async () => {
    const page = await openChart();
    const table = dialog()!.querySelector('table')!;
    expect([...table.querySelectorAll('tbody tr')].map(words)).toEqual([
      '02/04/2026 5 / 10 iep.chart.counts',
      '09/04/2026 6 / 10 iep.chart.belowMinimum',
      '09/04/2026 8 / 10 iep.chart.counts',
    ]);
    const isHidden = () => !!table.closest('.cdk-visually-hidden');
    expect(isHidden()).toBe(true);
    await page.click(page.button('iep.chart.showTable', dialog()!));
    expect(isHidden()).toBe(false);
    await page.click(page.button('iep.chart.hideTable', dialog()!));
    expect(isHidden()).toBe(true);
  });

  describe('with a follow-up check', () => {
    const check = { sessionId: 'x4', heldDate: '2026-05-08', value: 9, belowMinimum: false };
    const marks = () => drawnAs('polygon');

    it('has it as a mark of another shape, which the line does not go through', async () => {
      await openChart({ followUpChecks: [check] });
      expect(circles()).toHaveLength(3);
      expect(marks()).toHaveLength(1);
      const line = drawing().querySelector('polyline.results')!.getAttribute('points')!;
      expect(line.split(' ')).toHaveLength(3);
      expect(words(dialog()!.querySelector('.legend'))).toContain('iep.chart.followUpCheck');
      expect(said()).toBe('08/05/2026: 9 / 10 · iep.chart.followUpCheck');
    });

    it('has it among the points for the keyboard, and in the table', async () => {
      const page = await openChart({ followUpChecks: [{ ...check, heldDate: '2026-04-08' }] });
      circles()[1].focus();
      const key = 'ArrowLeft';
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await page.render();
      expect(document.activeElement).toBe(marks()[0]);
      expect([...dialog()!.querySelectorAll('tbody tr')].map(words)).toEqual([
        '02/04/2026 5 / 10 iep.chart.counts',
        '08/04/2026 9 / 10 iep.chart.followUpCheck',
        '09/04/2026 6 / 10 iep.chart.belowMinimum',
        '09/04/2026 8 / 10 iep.chart.counts',
      ]);
    });

    it('is drawn when there is no other result, and says nothing of checks without one', async () => {
      const page = await openChart({ points: [], followUpChecks: [check] });
      expect(marks()).toHaveLength(1);
      await page.click(page.button('common.close', dialog()!));
      await dialogGone(page);
      await page.click(page.button('iep.chart.open', item(page)));
      page.http.expectOne(CHART).flush(chartOfWorked);
      await page.render();
      expect(words(dialog())).not.toContain('iep.chart.followUpCheck');
    });
  });

  it('fits a phone with 60 sessions, each apart from the next', async () => {
    drawnAt(300);
    const start = Date.UTC(2026, 0, 1);
    const points = Array.from({ length: 60 }, (_, i) => ({
      sessionId: `x${i}`,
      // Now and then two of one day.
      heldDate: new Date(start + 86_400_000 * (i % 7 === 1 ? i - 1 : i)).toISOString().slice(0, 10),
      value: i % 11,
      belowMinimum: false,
    }));
    await openChart({ points, changes: [] });
    expect(at(drawing(), 'width')).toBe(300);
    const xs = circles().map((c) => at(c, 'cx'));
    expect(xs).toHaveLength(60);
    expect(xs[0]).toBeGreaterThan(0);
    expect(xs[59]).toBeLessThan(300);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeGreaterThan(2));
  });

  it('is one point in the middle, with one date, for one session', async () => {
    await openChart({ points: chartOfWorked.points.slice(0, 1), changes: [] });
    expect(circles()).toHaveLength(1);
    const line = drawing().querySelector('line.level')!;
    expect(at(circles()[0], 'cx')).toBe((at(line, 'x1') + at(line, 'x2')) / 2);
    expect(drawing().textContent!.match(/02\/04\/2026/g)).toHaveLength(1);
  });

  it('can be tried again when it could not be read', async () => {
    const page = await openPlan(inProgress(worked));
    await page.click(page.button('iep.chart.open', item(page)));
    page.http.expectOne(CHART).flush({}, { status: 500, statusText: 'Error' });
    await page.render();
    expect(drawing()).toBeNull();
    await page.click(page.button('common.retry', dialog()!));
    page.http.expectOne(CHART).flush(chartOfWorked);
    await page.render();
    expect(circles()).toHaveLength(3);
  });
});
