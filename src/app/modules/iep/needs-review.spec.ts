import { canBePressed, whyNot } from '@shared/testing';
import { Iep, IepObjective, ReviewFlag } from './data-access/models';
import { completed, inProgress, readOnly, sara, worked } from './testing/iep-data';
import { IEP, openPlan } from './testing/open-iep';
import { Opened, typeIn } from './testing/page-actions';

const O1 = `${IEP}/objectives/o1`;
const T = 'iep.review';
const noImprovement: ReviewFlag = {
  id: 'f1',
  kind: 'NoImprovement',
  since: '2026-04-09',
  answer: null,
};
const noSession: ReviewFlag = { ...noImprovement, id: 'f2', kind: 'NoSession' };
const flagged = (...reviewFlags: ReviewFlag[]): IepObjective => ({ ...worked, reviewFlags });
const withNumbers = (iep: Iep): Iep => ({
  ...iep,
  settings: { ...iep.settings, sessionsWithoutImprovement: 4, daysWithoutSession: 21 },
});

const item = (p: Opened) => p.el.querySelector<HTMLElement>('app-objective-item')!;
const flags = (p: Opened) => [...item(p).querySelectorAll<HTMLElement>('app-review-flag')];
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const refused = (code: string) => [{ code }, { status: 409, statusText: 'Conflict' }] as const;

describe('an objective that needs review', () => {
  it('says why by each rule and since when, beside its status', async () => {
    const page = await openPlan(withNumbers(inProgress(flagged(noImprovement, noSession))));
    expect(flags(page)).toHaveLength(2);
    expect(words(flags(page)[0])).toContain(`${T}.reasons.NoImprovement`);
    expect(words(flags(page)[0])).toContain(`${T}.since 09/04/2026`);
    expect(words(flags(page)[1])).toContain(`${T}.reasons.NoSession`);
    expect(words(item(page).querySelector('.marks')!)).toBe('iep.objectives.statuses.InProgress');
  });

  it('is only read by who may not change the objective', async () => {
    const page = await openPlan(readOnly(inProgress(flagged(noImprovement))));
    expect(words(flags(page)[0])).toContain(`${T}.reasons.NoImprovement`);
    expect(flags(page)[0].querySelector('button')).toBeNull();
  });

  it('gets a note on what will be tried, which is required, and the answer stands with the flag', async () => {
    const page = await openPlan(inProgress(flagged(noImprovement, noSession)));
    await page.click(page.button(`${T}.answer.open`, flags(page)[1]));
    expect(document.activeElement?.id).toBe('flag-note-f2');
    expect(words(item(page).querySelector('.form')!)).toContain(`${T}.about ${T}.kinds.NoSession`);
    await page.click(page.button(`${T}.answer.send`, item(page)));
    page.http.expectNone(`${O1}/review-flags/f2/answer`);
    expect(words(item(page))).toContain('validation.required');
    await typeIn(page, 'flag-note-f2', ' Picture cards ');
    await page.click(page.button(`${T}.answer.send`, item(page)));
    const post = page.http.expectOne(`${O1}/review-flags/f2/answer`);
    expect(post.request.body).toEqual({ note: 'Picture cards' });
    expect(post.request.headers.get('If-Match')).toBe('"7"');
    const answer = { by: sara, at: '2026-04-10T08:00:00Z', note: 'Picture cards' };
    post.flush(inProgress(flagged(noImprovement, { ...noSession, answer })));
    await page.render();
    expect(item(page).querySelector('form')).toBeNull();
    expect(words(flags(page)[1])).toContain('Picture cards Sara · 10/04/2026');
    expect(words(flags(page)[0])).not.toContain('Picture cards');
  });

  it('is dismissed with a note, and the other flag stays', async () => {
    const page = await openPlan(inProgress(flagged(noImprovement, noSession)));
    await page.click(page.button(`${T}.dismiss.open`, flags(page)[0]));
    await page.click(page.button(`${T}.dismiss.send`, item(page)));
    page.http.expectNone(`${O1}/review-flags/f1/dismiss`);
    await typeIn(page, 'flag-note-f1', 'Known, he was ill');
    await page.click(page.button(`${T}.dismiss.send`, item(page)));
    const post = page.http.expectOne(`${O1}/review-flags/f1/dismiss`);
    expect(post.request.body).toEqual({ note: 'Known, he was ill' });
    post.flush(inProgress(flagged(noSession)));
    await page.render();
    expect(flags(page)).toHaveLength(1);
    expect(words(flags(page)[0])).toContain(`${T}.reasons.NoSession`);
  });

  it('is answered with another target in the form of the objective', async () => {
    const page = await openPlan({ ...inProgress(flagged(noImprovement)), skillServices: [] });
    await page.click(page.button(`${T}.change`, flags(page)[0]));
    expect(words(item(page).querySelector('.form')!)).toContain(`${T}.changeHint`);
    await typeIn(page, 'target-o1', '8');
    await typeIn(page, 'target-reason-o1', 'Too far for this term');
    await page.click(page.button('common.save', item(page)));
    const put = page.http.expectOne(O1);
    expect(put.request.body).toMatchObject({
      objective: { target: 8 },
      reason: 'Too far for this term',
      answersFlagId: 'f1',
    });
    const answer = { by: sara, at: '2026-04-10T08:00:00Z', note: null };
    put.flush(inProgress(flagged({ ...noImprovement, answer })));
    await page.render();
    expect(words(flags(page)[0])).toContain(`${T}.changed`);
  });

  it('says in the form which flags another target or rule answers, also after an ordinary edit', async () => {
    const page = await openPlan({
      ...inProgress(flagged(noImprovement, noSession)),
      skillServices: [],
    });
    const both = `${T}.kinds.NoImprovement and ${T}.kinds.NoSession`;
    await page.click(page.button('iep.edit', item(page)));
    expect(words(item(page).querySelector('.form')!)).toContain(`${T}.editHint ${both}`);
    await page.click(page.button('common.cancel', item(page)));
    await page.click(page.button(`${T}.change`, flags(page)[1]));
    expect(words(item(page).querySelector('.form')!)).toContain(`${T}.changeHint ${both}`);
  });

  it('says nothing of an answer in the form of an objective without a flag', async () => {
    const page = await openPlan({ ...inProgress(worked), skillServices: [] });
    await page.click(page.button('iep.edit', item(page)));
    expect(words(item(page).querySelector('.form')!)).not.toContain(T);
  });

  it('does not turn into an ordinary edit when the flag has gone while its form was open', async () => {
    const page = await openPlan({ ...inProgress(flagged(noImprovement)), skillServices: [] });
    await page.click(page.button(`${T}.change`, flags(page)[0]));
    await typeIn(page, 'target-o1', '8');
    await typeIn(page, 'target-reason-o1', 'Too far for this term');
    await page.click(page.button('common.save', item(page)));
    page.http.expectOne(O1).flush(...refused('iep.review_flags.closed'));
    await page.render();
    page.http.expectOne(IEP).flush({ ...inProgress(worked), skillServices: [] });
    await page.render();
    expect(flags(page)).toHaveLength(0);
    expect(words(item(page).querySelector('.form')!)).toContain(`${T}.gone`);
    expect(whyNot(page.button('common.save', item(page))!)).toContain(`${T}.gone`);
    await page.click(page.button('common.cancel', item(page)));
    await page.click(page.button('iep.edit', item(page)));
    expect(words(item(page).querySelector('.form')!)).not.toContain(`${T}.gone`);
    expect(canBePressed(page.button('common.save', item(page))!)).toBe(true);
  });

  it('an ordinary edit names no flag to the API, which answers them by what changed', async () => {
    const page = await openPlan({ ...inProgress(flagged(noImprovement)), skillServices: [] });
    await page.click(page.button('iep.edit', item(page)));
    await typeIn(page, 'priority-o1', '2');
    await page.click(page.button('common.save', item(page)));
    expect(page.http.expectOne(O1).request.body).not.toHaveProperty('answersFlagId');
  });

  it('says so when the flag cleared or was dismissed meanwhile', async () => {
    const page = await openPlan(inProgress(flagged(noImprovement)));
    await page.click(page.button(`${T}.dismiss.open`, flags(page)[0]));
    await typeIn(page, 'flag-note-f1', 'Known');
    await page.click(page.button(`${T}.dismiss.send`, item(page)));
    page.http
      .expectOne(`${O1}/review-flags/f1/dismiss`)
      .flush(...refused('iep.review_flags.closed'));
    await page.render();
    page.http.expectOne(IEP).flush(inProgress(worked));
    await page.render();
    expect(flags(page)).toHaveLength(0);
    expect(item(page).querySelector('form')).toBeNull();
    expect(page.el.textContent).toContain('iep.errors.review_flags.closed');
  });
});

it('nothing is flagged on an objective without a flag, or on an IEP that ended', async () => {
  const page = await openPlan({
    ...completed,
    academicServices: readOnly(inProgress(worked)).academicServices,
  });
  expect(flags(page)).toHaveLength(0);
});

it('the history says which flag was answered or dismissed, with the note', async () => {
  const of = { value: null, ar: null, en: 'Reads ten words' };
  const value = (text: string) => ({ value: text, ar: null, en: null });
  const page = await openPlan(inProgress(worked), [
    {
      id: 'h1',
      kind: 'ReviewFlagDismissed',
      by: sara,
      at: '2026-04-10T08:00:00Z',
      changes: [
        { field: 'reviewFlag', before: null, after: value('NoSession'), of },
        { field: 'note', before: null, after: value('Known, he was ill'), of },
      ],
    },
  ]);
  const line = words(page.el.querySelector('app-history-card li')!);
  expect(line).toContain('iep.history.kinds.ReviewFlagDismissed');
  expect(line).toContain(`iep.history.fields.reviewFlag · Reads ten words: ${T}.kinds.NoSession`);
  expect(line).toContain('Known, he was ill');
});
