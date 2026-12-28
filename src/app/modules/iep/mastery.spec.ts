import { FollowUpCheck } from './data-access/progress-models';
import { Iep, IepObjective } from './data-access/models';
import { completed, inProgress, mastered, point, readOnly, sara, worked } from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import { Opened, choose, typeIn } from './testing/page-actions';

const O1 = `${IEP}/objectives/o1`;
const NEEDS_REASON = 'iep.errors.objectives.mastery_reason_needed';
/** Each text apart, as they stand on the page, without the marks that keep a value in its place. */
const words = (el: Element | null | undefined) => {
  if (!el) return '';
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  while (texts.nextNode()) found.push(texts.currentNode.textContent!);
  return found
    .join(' ')
    .replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};
const item = (p: Opened) => p.el.querySelector<HTMLElement>('app-objective-item')!;
const buttons = (p: Opened) =>
  [...item(p).querySelectorAll('.actions button .mdc-button__label')].map((b) =>
    b.firstChild!.textContent!.trim(),
  );
const reason = () => document.querySelector<HTMLTextAreaElement>('#reason-o1')!;
const refused = (code: string) => [{ code }, { status: 409, statusText: 'Conflict' }] as const;
const ruleMet: IepObjective = { ...worked, status: 'RuleMet' };

async function answer(p: Opened, iep: Iep) {
  p.http.expectOne(IEP).flush(iep);
  await p.render();
}

describe('an objective whose mastery rule is met', () => {
  it('is confirmed with one button, after a question, without a reason', async () => {
    const page = await openPlan(inProgress(ruleMet));
    expect(words(item(page))).toContain('iep.progress.ruleMet');
    expect(buttons(page)).not.toContain('iep.actions.master.open');
    page.confirms.answer = false;
    await page.click(page.button('iep.actions.confirm.open', item(page)));
    page.http.expectNone(`${O1}/master`);
    page.confirms.answer = true;
    await page.click(page.button('iep.actions.confirm.open', item(page)));
    expect(page.asked.at(-1)!.params).toMatchObject({ name: 'Reads ten words' });
    const post = page.http.expectOne(`${O1}/master`);
    expect(post.request.body).toEqual({ reason: null });
    expect(post.request.headers.get('If-Match')).toBe('"7"');
    post.flush(inProgress(mastered));
    await page.render();
    expect(words(item(page).querySelector('.marks'))).toBe('iep.objectives.statuses.Mastered');
    expect(document.activeElement).toBe(item(page).querySelector('h4'));
  });

  it('asks for the reason when a session changed the status meanwhile, and keeps what is typed', async () => {
    const page = await openPlan(inProgress(ruleMet));
    await page.click(page.button('iep.actions.confirm.open', item(page)));
    page.http.expectOne(`${O1}/master`).flush(...refused('iep.objectives.mastery_reason_needed'));
    await page.render();
    expect(document.activeElement).toBe(reason());
    expect(words(item(page).querySelector('[role=alert]'))).toBe(NEEDS_REASON);
    // The IEP is read again behind the form.
    await typeIn(page, 'reason-o1', 'Does it at home');
    await answer(page, inProgress(worked));
    expect(reason().value).toBe('Does it at home');
    expect(words(item(page).querySelector('.marks'))).toBe('iep.objectives.statuses.InProgress');
    await page.click(page.button('iep.actions.master.send', item(page)));
    const post = page.http.expectOne(`${O1}/master`);
    expect(post.request.body).toEqual({ reason: 'Does it at home' });
    // Another refusal takes the place of the first.
    post.flush(...CONFLICT);
    await page.render();
    await answer(page, { ...inProgress(ruleMet), version: 9 });
    expect([...item(page).querySelectorAll('[role=alert]')].map(words).filter(Boolean)).toEqual([
      'iep.errors.conflict',
    ]);
    expect(reason().value).toBe('Does it at home');
    await page.click(page.button('iep.actions.master.send', item(page)));
    const again = page.http.expectOne(`${O1}/master`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    again.flush(inProgress(mastered));
    await page.render();
    expect(item(page).querySelector('form, [role=alert]')).toBeNull();
  });

  it('says so when somebody else was faster', async () => {
    const page = await openPlan(inProgress(ruleMet));
    await page.click(page.button('iep.actions.confirm.open', item(page)));
    page.http.expectOne(`${O1}/master`).flush(...refused('iep.objectives.read_only'));
    await page.render();
    await answer(page, inProgress(mastered));
    expect(words(item(page).querySelector('[role=alert]'))).toBe('iep.errors.objectives.read_only');
    expect(page.button('iep.actions.confirm.open', item(page))).toBeUndefined();
  });
});

describe('an objective whose mastery rule is not met', () => {
  it.each(['NotStarted', 'InProgress'] as const)(
    'that is %s is marked as mastered among its other actions, with a reason',
    async (status) => {
      const page = await openPlan(inProgress({ ...worked, status }));
      expect(page.button('iep.actions.confirm.open', item(page))).toBeUndefined();
      await page.click(page.button('iep.actions.master.open', item(page)));
      await page.click(page.button('iep.actions.master.send', item(page)));
      page.http.expectNone(`${O1}/master`);
      expect(words(item(page))).toContain('validation.required');
      await typeIn(page, 'reason-o1', ' Does it at home ');
      await page.click(page.button('iep.actions.master.send', item(page)));
      const post = page.http.expectOne(`${O1}/master`);
      expect(post.request.body).toEqual({ reason: 'Does it at home' });
    },
  );
});

describe('a Mastered objective', () => {
  it('says who confirmed it and when, the reason if there is one, and has no percent', async () => {
    const page = await openPlan(inProgress(mastered));
    expect(words(item(page))).toContain('iep.objectives.masteredBy Sara · 10/04/2026');
    expect(words(item(page))).not.toContain('iep.objectives.masteryReason');
    expect(words(item(page).querySelector('app-objective-progress'))).toBe(
      'iep.progress.latest 8 / 10 · 09/04/2026',
    );
    expect(buttons(page)).toEqual(['iep.edit', 'iep.actions.reopen.open']);

    const mastery = { ...mastered.mastery!, reason: 'Does it at home' };
    await page.click(page.button('iep.actions.reopen.open', item(page)));
    page.http.expectOne(`${O1}/reopen`).flush(inProgress({ ...mastered, mastery }));
    await page.render();
    expect(words(item(page))).toContain('iep.objectives.masteryReason Does it at home');
  });

  it('is reopened after a question', async () => {
    const page = await openPlan(inProgress(mastered));
    await page.click(page.button('iep.actions.reopen.open', item(page)));
    expect(page.asked[0].messageKey).toBe('iep.actions.reopen.message');
    const post = page.http.expectOne(`${O1}/reopen`);
    expect(post.request.body).toBeNull();
    post.flush(inProgress(worked));
    await page.render();
    expect(words(item(page).querySelector('.marks'))).toBe('iep.objectives.statuses.InProgress');
    expect(words(item(page))).not.toContain('iep.objectives.masteredBy');
  });

  it('is only read by who may not decide', async () => {
    const page = await openPlan(readOnly(inProgress(mastered)));
    expect(buttons(page)).toEqual([]);
    expect(words(item(page))).toContain('iep.objectives.masteredBy');
  });

  it('can get another target and mastery rule, sends the rest as it is, and says that it stays', async () => {
    // A unit in one language only is no reason to hold the target back.
    const inOneLanguage: IepObjective = {
      ...mastered,
      measurementType: 'Quantity',
      unit: { ar: null, en: 'times' },
      direction: 'LowerIsBetter',
      target: 3,
      points: [point],
    };
    const page = await openPlan({
      ...inProgress(inOneLanguage),
      // A point that is free would have the offer read for a full form.
      canAddObjective: true,
    });
    await page.click(page.button('iep.edit', item(page)));
    page.http.expectNone((r) => r.url.endsWith('/objective-offer'));
    const form = item(page).querySelector('form')!;
    expect([...form.querySelectorAll('input, mat-select')].map((f) => f.id)).toEqual([
      'target-o1',
      'sessions-o1',
      'order-o1',
    ]);
    expect(words(form)).toContain('iep.objectives.staysMastered');
    expect(form.querySelector('fieldset')).toBeNull();
    await typeIn(page, 'target-o1', '2');
    await choose(page, 'order-o1', 'iep.order.false');
    await typeIn(page, 'target-reason-o1', 'It holds with less help');
    await page.click(page.button('common.save', form));
    const put = page.http.expectOne(O1);
    expect(put.request.body).toEqual({
      objective: {
        measurementType: 'Quantity',
        unit: { ar: null, en: 'times' },
        direction: 'LowerIsBetter',
        target: 2,
        trials: null,
        minimumAttempts: null,
        masteryRule: { sessions: 3, consecutive: false },
        strategyId: 'st1',
        priority: 1,
        pointIds: ['p1'],
      },
      reason: 'It holds with less help',
    });
  });

  it('that was mastered while its form was open keeps the target that is typed, and nothing else', async () => {
    const page = await openPlan({ ...inProgress(worked), skillServices: [] });
    await page.click(page.button('iep.edit', item(page)));
    await typeIn(page, 'target-o1', '9');
    await typeIn(page, 'target-reason-o1', 'Faster than expected');
    await typeIn(page, 'priority-o1', '5');
    const save = () => page.click(page.button('common.save', item(page)));
    await save();
    page.http.expectOne(O1).flush(...refused('iep.objectives.read_only'));
    await page.render();
    await answer(page, { ...inProgress(mastered), skillServices: [] });
    expect(words(item(page).querySelector('[role=alert]'))).toBe('iep.errors.objectives.read_only');
    expect(document.querySelector('#priority-o1')).toBeNull();
    await save();
    expect(page.http.expectOne(O1).request.body).toMatchObject({
      objective: { target: 9, priority: 1 },
      reason: 'Faster than expected',
    });
  });
});

describe('the follow-up check of a Mastered objective', () => {
  const withCheck = (check: Partial<FollowUpCheck>, extra: Partial<IepObjective> = {}) => ({
    ...mastered,
    ...extra,
    mastery: {
      ...mastered.mastery!,
      followUpCheck: { ...mastered.mastery!.followUpCheck!, ...check },
    },
  });
  const result = { value: 7, date: '2026-05-10' };
  const T = 'iep.objectives.check';

  it.each<{ when: string; objective: IepObjective; shown: string }>([
    {
      when: 'its day is still to come',
      objective: mastered,
      shown: `${T}.again 08/05/2026`,
    },
    { when: 'it is due', objective: withCheck({ isDue: true }), shown: `${T}.due` },
    {
      when: 'the skill is still holding',
      objective: withCheck({ result, isHolding: true }),
      shown: `${T}.holding 7 / 10 · 10/05/2026`,
    },
    {
      when: 'the result does not reach the target',
      objective: withCheck({ result, isHolding: false }),
      shown: `${T}.below 7 / 10 · 10/05/2026`,
    },
    {
      when: 'the result does not reach the target, and lower is better',
      objective: withCheck(
        { result, isHolding: false },
        {
          measurementType: 'Quantity',
          unit: { ar: 'مرات', en: 'times' },
          direction: 'LowerIsBetter',
        },
      ),
      shown: `${T}.above 7 times · 10/05/2026`,
    },
    {
      when: 'it had too few attempts, which says neither',
      objective: withCheck({ result, isBelowMinimum: true }),
      shown: `${T}.done 7 / 10 · 10/05/2026 ${T}.tooFew`,
    },
  ])('says where it stands when $when', async ({ objective, shown }) => {
    const page = await openPlan(readOnly(inProgress(objective)));
    expect(words(item(page).querySelector('app-follow-up-check'))).toBe(shown);
  });

  it('is not named when none is asked for', async () => {
    const mastery = { ...mastered.mastery!, followUpCheck: null };
    const page = await openPlan(inProgress({ ...mastered, mastery }));
    expect(words(item(page))).not.toContain(T);
  });

  it('is asked for by nobody once the IEP ended, and one that was made stays', async () => {
    const ended = (o: IepObjective): Iep => ({
      ...completed,
      academicServices: readOnly(inProgress(o)).academicServices,
    });
    const page = await openPlan(ended(mastered));
    expect(words(item(page))).not.toContain(T);
    expect(words(item(page))).toContain(`iep.objectives.masteredBy ${sara.fullNameEn}`);
  });

  // Of a check that is all there is, also one of an earlier mastery, only the API knows.
  it.each([true, false])(
    'leads to the chart by what the API says of it: %s',
    async (hasResults) => {
      const progress = { percent: null, basedOn: 0, latest: null, hasResults };
      const page = await openPlan(inProgress({ ...worked, progress }, { ...mastered, progress }));
      const buttons = [...page.el.querySelectorAll('app-objective-item')].map(
        (o) => !!page.button('iep.chart.open', o),
      );
      expect(buttons).toEqual([hasResults, hasResults]);
    },
  );
});

it('the history says why it was mastered and when the check is, and what came back with a reopening', async () => {
  const value = (text: string) => ({ value: text, ar: null, en: null });
  const of = { value: null, ar: null, en: 'Reads ten words' };
  const line = { by: sara, at: '2026-04-10T08:00:00Z' };
  const page = await openPlan(inProgress(mastered), [
    {
      ...line,
      id: 'h2',
      kind: 'ObjectiveReopened',
      changes: [{ field: 'instruction', before: null, after: value('Read together'), of }],
    },
    {
      ...line,
      id: 'h1',
      kind: 'ObjectiveMastered',
      changes: [
        { field: 'reason', before: null, after: value('Does it at home'), of },
        { field: 'followUpCheckOn', before: null, after: value('2026-05-08'), of },
      ],
    },
  ]);
  const [reopened, confirmed] = [...page.el.querySelectorAll('app-history-card li')].map(words);
  expect(reopened).toContain('iep.history.kinds.ObjectiveReopened');
  expect(reopened).toContain('iep.history.fields.instruction · Reads ten words Read together');
  expect(confirmed).toContain('iep.history.fields.reason · Reads ten words: Does it at home');
  expect(confirmed).toContain('iep.history.fields.followUpCheckOn · Reads ten words: 08/05/2026');
});

it('a goal says beside its count that it is mastered', async () => {
  const iep = inProgress(mastered);
  const mark = (p: Opened) => words(p.el.querySelector('.goal app-progress-average app-tag'));
  const page = await openPlan({
    ...iep,
    academicServices: [{ ...iep.academicServices[0], isMastered: true }],
  });
  expect(mark(page)).toBe('iep.objectives.statuses.Mastered');
});
