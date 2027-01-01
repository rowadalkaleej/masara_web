import { canBePressed, expectFocusOn, expectFocusWaitsOn, whyNot } from '@shared/testing';
import { IepEntry } from './data-access/models';
import {
  draft,
  earlyTemplate,
  inPrimary,
  options,
  primaryOptions,
  primaryTemplate,
  standard,
  started,
} from './testing/iep-data';
import { CONFLICT, IEP, SET_UP, openIep, openSetUp } from './testing/open-iep';

type Opened = Awaited<ReturnType<typeof openSetUp>>;

const start = (p: Opened) => p.button('iep.setUp.start')!;
const question = (p: Opened) => p.el.querySelector<HTMLElement>('.question');
const age = (p: Opened) => p.el.querySelector('.age')!.textContent!;
const cards = (p: Opened) => [...p.el.querySelectorAll<HTMLElement>('app-template-card')];
const names = (of: HTMLElement[]) => of.map((c) => c.querySelector('h3')!.textContent!.trim());
const chosen = (p: Opened) => names(cards(p).filter((c) => c.querySelector('.chosen')));

/** Chooses the Age range "Primary". The API answers with its template when the IEP has another one. */
async function choosePrimary(p: Opened, otherTemplate: IepEntry | null) {
  await p.click(p.button('iep.setUp.changeRange'));
  await p.click(p.button('Primary', p.el.querySelector('.ranges')!));
  const put = p.http.expectOne(`${IEP}/age-range`);
  expect(put.request.body).toEqual({ ageRangeId: 'r2' });
  put.flush({ iep: inPrimary, otherTemplate });
  await p.render();
  return put.request;
}

/** The first screen while it asks whether to switch to the template of "Primary". */
async function openAsking() {
  const page = await openSetUp(draft, options);
  await choosePrimary(page, primaryTemplate);
  page.http.expectOne(SET_UP).flush(primaryOptions);
  await page.render();
  return page;
}

describe('the first screen of a new Draft IEP', () => {
  it('has a title of its own in place of that of the IEP, so that it is read', async () => {
    const page = await openIep('/iep/ieps/i1');
    const title = page.el.querySelector('h1')!;
    expect(title.textContent).toContain('iep.title');
    page.http.expectOne(IEP).flush(draft);
    await page.render();
    expect(title.isConnected).toBe(false);
    const titles = [...page.el.querySelectorAll('h1')];
    expect(titles.map((h1) => h1.textContent!.trim())).toEqual(['iep.setUp.title']);
  });

  it('shows the age, the age range and the fitting templates as cards, the one of the IEP chosen', async () => {
    const page = await openSetUp(draft, options);
    expect(age(page)).toContain('4 years and 2 months');
    expect(age(page)).toContain('Early years');
    expect(names(cards(page))).toEqual(['Early years template', 'Standard template']);
    expect(chosen(page)).toEqual(['Early years template']);
    // Gold is for what waits.
    expect(cards(page)[0].querySelector('.chosen .tag-information')).not.toBeNull();
    expect(cards(page)[0].textContent).toContain('For most children before school');
    expect(canBePressed(start(page))).toBe(true);
    expect(question(page)).toBeNull();
  });

  it('says on each card for which ages the template is', async () => {
    const page = await openSetUp(inPrimary, primaryOptions);
    const ages = (c: HTMLElement) => c.querySelector('.ages')!.textContent!.trim();
    expect(names(cards(page))).toEqual([
      'Primary template',
      'Early years template',
      'Standard template',
    ]);
    expect(cards(page).map(ages)).toEqual([
      'Early years and Primary',
      'Early years',
      'iep.offer.allAges',
    ]);
  });

  it('starts the IEP and then shows the plan itself', async () => {
    const page = await openSetUp(draft, options);
    await page.click(start(page));
    const post = page.http.expectOne(`${IEP}/start`);
    expect(post.request.headers.get('If-Match')).toBe('"5"');
    post.flush(started);
    await page.render();
    expect(page.el.querySelector('app-iep-plan')).not.toBeNull();
    expect(page.el.querySelector('app-iep-set-up')).toBeNull();
  });

  it('says so when the age is in no age range, and offers to choose one', async () => {
    const page = await openSetUp({ ...draft, ageRange: null, template: standard }, options);
    expect(age(page)).toContain('iep.setUp.noRange');
    expect(page.button('iep.setUp.chooseRange')).toBeDefined();
    expect(canBePressed(start(page))).toBe(true);
  });

  it('has the focus on the button of the age ranges again once one was chosen', async () => {
    const page = await openSetUp(draft, options);
    await page.click(page.button('iep.setUp.changeRange'));
    const primary = page.button('Primary', page.el.querySelector('.ranges')!)!;
    primary.focus();
    await page.click(primary);
    expectFocusWaitsOn('iep.setUp.changeRange');
    page.http.expectOne(`${IEP}/age-range`).flush({ iep: inPrimary, otherTemplate: null });
    await page.render();
    expectFocusWaitsOn('iep.setUp.changeRange');
    page.http.expectOne(SET_UP).flush(primaryOptions);
    await page.render();
    expectFocusOn('iep.setUp.changeRange');
  });

  it('marks another age range as the choice of a Supervisor', async () => {
    const page = await openSetUp(draft, options);
    const request = await choosePrimary(page, null);
    expect(request.headers.get('If-Match')).toBe('"5"');
    page.http.expectOne(SET_UP).flush(primaryOptions);
    await page.render();
    expect(age(page)).toContain('Primary');
    expect(age(page)).toContain('iep.ageRangeChosen');
  });

  it('sends nothing when the age range of the IEP is chosen again', async () => {
    const page = await openSetUp(draft, options);
    await page.click(page.button('iep.setUp.changeRange'));
    await page.click(page.button('Early years', page.el.querySelector('.ranges')!));
    page.http.expectNone(`${IEP}/age-range`);
    expect(page.el.querySelector('.ranges')).toBeNull();
  });

  it('does not ask about the template when it would stay the same', async () => {
    const page = await openSetUp(draft, options);
    await choosePrimary(page, null);
    page.http.expectOne(SET_UP).flush({ ...primaryOptions, ageRangeTemplateId: 't1' });
    await page.render();
    expect(question(page)).toBeNull();
    expect(canBePressed(start(page))).toBe(true);
  });

  it('does not ask about an age range that nobody chose', async () => {
    const page = await openSetUp({ ...draft, template: standard }, options);
    expect(question(page)).toBeNull();
    expect(canBePressed(start(page))).toBe(true);
  });

  it('does not start before what is offered for the new age range is read', async () => {
    const page = await openSetUp(draft, options);
    await choosePrimary(page, null);
    page.http.expectOne(SET_UP).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(whyNot(start(page))).toBe('common.loadFailed');
    const range = page.el.querySelector('.age button')!;
    expect(whyNot(range)).toBe('common.loadFailed');
    await page.click(page.button('common.retry'));
    page.http.expectOne(SET_UP).flush(primaryOptions);
    await page.render();
    expect(cards(page)).toHaveLength(3);
  });

  it('shows a template that is no longer offered as the chosen one, without a page', async () => {
    const gone = { ...earlyTemplate, id: 't9', nameEn: 'Old template' };
    const page = await openSetUp({ ...draft, template: gone }, options);
    expect(chosen(page)).toEqual(['Old template']);
    const card = cards(page).find((c) => c.querySelector('.chosen'))!;
    expect(card.textContent).toContain('iep.setUp.noLongerOffered');
    expect(card.querySelector('a')).toBeNull();
  });
});

describe('the question about the template of another age range', () => {
  it('leaves the template as it is and holds back the start until it is answered', async () => {
    const page = await openSetUp(draft, options);
    await choosePrimary(page, primaryTemplate);
    // Also before what is offered for the new range is read.
    expect(question(page)).not.toBeNull();
    expect(whyNot(start(page))).toBe('common.loading');
    page.http.expectOne(SET_UP).flush(primaryOptions);
    await page.render();
    expect(question(page)).not.toBeNull();
    expect(chosen(page)).toEqual(['Early years template']);
    expect(whyNot(start(page))).toBe('iep.setUp.answerFirst');
    expect(page.el.textContent).toContain('iep.setUp.answerFirst');
  });

  it('switches the template when the answer is yes', async () => {
    const page = await openAsking();
    page.button('iep.setUp.question.yes')!.focus();
    await page.click(page.button('iep.setUp.question.yes'));
    expectFocusWaitsOn('iep.setUp.question.yes');
    const put = page.http.expectOne(`${IEP}/template`);
    expect(put.request.body).toEqual({ templateId: 't2' });
    expect(put.request.headers.get('If-Match')).toBe('"6"');
    put.flush({ ...inPrimary, template: primaryTemplate, version: 7 });
    await page.render();
    expect(question(page)).toBeNull();
    expect(chosen(page)).toEqual(['Primary template']);
    expect(canBePressed(start(page))).toBe(true);
    expectFocusOn('iep.setUp.title');
  });

  it('still asks when the switch failed', async () => {
    const page = await openAsking();
    await page.click(page.button('iep.setUp.question.yes'));
    page.http.expectOne(`${IEP}/template`).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(question(page)).not.toBeNull();
    expect(whyNot(start(page))).toBe('iep.setUp.answerFirst');
  });

  it('keeps the template when the answer is no, and sends nothing', async () => {
    const page = await openAsking();
    await page.click(page.button('iep.setUp.question.no'));
    page.http.expectNone(`${IEP}/template`);
    expect(question(page)).toBeNull();
    expect(chosen(page)).toEqual(['Early years template']);
    expect(canBePressed(start(page))).toBe(true);
  });

  it('stays after the page of a template was opened and left', async () => {
    const page = await openAsking();
    await page.click(page.link('iep.setUp.details', cards(page).at(-1)));
    expect(page.el.querySelector('app-template-page')).not.toBeNull();
    await page.click(page.link('iep.setUp.back'));
    expect(question(page)).not.toBeNull();
    expect(whyNot(start(page))).toBe('iep.setUp.answerFirst');
  });

  it('is answered by using a template from its page', async () => {
    const page = await openAsking();
    await page.click(
      page.link(
        'iep.setUp.details',
        cards(page).find((c) => c.textContent!.includes('Standard')),
      ),
    );
    await page.click(page.button('iep.setUp.use'));
    const put = page.http.expectOne(`${IEP}/template`);
    expect(put.request.body).toEqual({ templateId: 't0' });
    put.flush({ ...inPrimary, template: standard, version: 7 });
    await page.render();
    expect(page.el.querySelector('app-template-page')).toBeNull();
    expect(question(page)).toBeNull();
    expect(chosen(page)).toEqual(['Standard template']);
    expect(canBePressed(start(page))).toBe(true);
  });

  it('is asked again when the page was left before the start', async () => {
    const page = await openSetUp(inPrimary, primaryOptions);
    expect(question(page)).not.toBeNull();
    expect(whyNot(start(page))).toBe('iep.setUp.answerFirst');
  });

  it('is worked out again when somebody else changed the IEP meanwhile', async () => {
    const page = await openSetUp(draft, options);
    start(page).focus();
    await page.click(start(page));
    page.http.expectOne(`${IEP}/start`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(inPrimary);
    await page.render();
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain('iep.errors.conflict');
    // What is offered is read again.
    expectFocusWaitsOn('iep.setUp.start');
    page.http.expectOne(SET_UP).flush(primaryOptions);
    await page.render();
    expect(question(page)).not.toBeNull();
    expect(whyNot(start(page))).toBe('iep.setUp.answerFirst');
  });
});

describe('the page of a template', () => {
  it('shows the settings to read, with one button to use the template', async () => {
    const page = await openSetUp(draft, options, '/iep/ieps/i1?template=t0');
    const el = page.el.querySelector('app-template-page')!;
    expect(page.el.textContent).toContain('Standard template');
    expect(el.textContent).toContain('6 months');
    expect(el.querySelectorAll('input, mat-select, textarea')).toHaveLength(0);
    expect(page.button('iep.setUp.use')).toBeDefined();
    expect(page.el.querySelectorAll('button')).toHaveLength(1);
  });

  it.each([
    ['t0', 'iep.offer.allAges'],
    ['t1', 'Early years'],
  ])('says for which ages the template %s is', async (id, ages) => {
    const page = await openSetUp(draft, options, `/iep/ieps/i1?template=${id}`);
    const shown = page.el.querySelector('app-template-page .ages')!;
    expect(shown.textContent!.trim()).toBe(ages);
  });

  it('has no button for the template that the IEP has', async () => {
    const page = await openSetUp(draft, options, '/iep/ieps/i1?template=t1');
    expect(page.button('iep.setUp.use')).toBeUndefined();
    expect(page.el.querySelector('app-template-page')!.textContent).toContain('iep.setUp.chosen');
  });

  it('is the cards again when there is no such template', async () => {
    const page = await openSetUp(draft, options, '/iep/ieps/i1?template=nope');
    expect(page.el.querySelector('app-template-page')).toBeNull();
    expect(cards(page)).toHaveLength(2);
  });
});

describe('the age range and the template after the start', () => {
  it('has its own title from the start, so that it is read once', async () => {
    const page = await openIep('/iep/ieps/i1/set-up');
    const title = page.el.querySelector('h1')!;
    expect(title.textContent).toContain('iep.setUp.changeTitle');
    page.http.expectOne(IEP).flush(started);
    await page.render();
    expect(page.el.querySelector('app-iep-set-up')).not.toBeNull();
    expect(page.el.querySelectorAll('h1')).toHaveLength(1);
    expect(page.el.querySelector('h1')).toBe(title);
  });

  it('can still be changed on a Draft', async () => {
    const page = await openSetUp(started, options, '/iep/ieps/i1/set-up');
    expect(cards(page)).toHaveLength(2);
    expect(page.button('iep.setUp.start')).toBeUndefined();
    expect(page.link('iep.setUp.toPlan')!.getAttribute('href')).toBe('/iep/ieps/i1');
  });

  it('is an age range only on an Active IEP, which says that its template stays', async () => {
    const page = await openSetUp(
      { ...started, status: 'Active', canSwitchTemplate: false },
      options,
      '/iep/ieps/i1/set-up',
    );
    expect(cards(page)).toHaveLength(0);
    expect(page.el.textContent).toContain('iep.templateStays');
    expect(page.button('iep.setUp.changeRange')).toBeDefined();
  });
});
