import { objectiveFragment } from '@core';
import { canBePressed, expectFocusWaitsOn, whyNot } from '@shared/testing';
import { HistoryItem, Iep } from './data-access/models';
import { IepCarryOver, IepToSettle, ObjectiveToCarry } from './data-access/next-models';
import {
  activated,
  addedSection,
  completed,
  draft,
  entry,
  mona,
  noSections,
  objective,
  readOnly,
  sara,
  social,
  speech,
  started,
  summary,
} from './testing/iep-data';
import {
  ACTIVATION,
  API,
  CONFLICT,
  HISTORY,
  IEP,
  SET_UP,
  openIep,
  openPlan,
} from './testing/open-iep';
import { Opened, checkboxOf, dialog, dialogGone, typeIn } from './testing/page-actions';

type Page = Pick<Opened, 'el' | 'render' | 'click' | 'button' | 'link' | 'http'>;

const LIST = `${API}/students/s1/ieps`;
const NEXT = `${IEP}/next`;
const CARRY = `${IEP}/carry-over`;
const PREPARE = 'iep.next.prepare.open';
const conflict = { status: 409, statusText: 'Conflict' };

/** Without the marks that keep a value in its place in the sentence. */
const words = (el: Element | null | undefined) =>
  el?.textContent
    ?.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const valueOf = (root: ParentNode, label: string) =>
  words(
    [...root.querySelectorAll('dt')].find((dt) => words(dt) === label)?.nextElementSibling ?? null,
  );
const facts = (p: Page) => p.el.querySelector<HTMLElement>('.facts')!;
const menuItems = () => [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
async function fromMenu(p: Page, item: string) {
  await p.click(p.el.querySelector<HTMLElement>('app-page-header [aria-haspopup=menu]'));
  await p.click(menuItems().find((i) => words(i) === item));
}

const from = {
  id: 'i0',
  status: 'Active' as const,
  startDate: '2026-03-12',
  endDate: '2026-06-25',
};
const running: Iep = { ...activated, canPrepareNext: true };
const next = (toSettle: IepToSettle[] = [], extra: Partial<Iep['carriedOver']> = {}): Iep => ({
  ...started,
  preparedFrom: from,
  carriedOver: { toSettle, offersObjectives: true, objectivesChosenAt: null, ...extra },
  canDelete: true,
});
const answered = '2026-03-12T08:00:00Z';

async function openList(list: object[]) {
  const page = await openIep('/iep/students/s1');
  page.http.expectOne(LIST).flush(list);
  await page.render();
  return page;
}

describe('preparing the next IEP', () => {
  it('says first what is made and that this IEP stays, and opens the Draft on its first screen', async () => {
    const page = await openPlan(running);
    await fromMenu(page, PREPARE);
    expect(page.asked[0].messageKey).toBe('iep.next.prepare.message');
    const post = page.http.expectOne(NEXT);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toBeNull();
    page.button(PREPARE)!.focus();
    expectFocusWaitsOn(PREPARE);
    await page.click(page.button(PREPARE));
    expect(page.asked).toHaveLength(1);
    post.flush({ ...draft, id: 'i7' }, { status: 201, statusText: 'Created' });
    await page.render();
    expect(page.router.url).toBe('/iep/ieps/i7');
    page.http.expectOne(`${API}/ieps/i7`).flush({ ...draft, id: 'i7' });
    await page.render();
    expect(page.el.querySelector('app-iep-set-up')).not.toBeNull();
  });

  it('makes nothing when the answer is no', async () => {
    const page = await openPlan(running);
    page.confirms.answer = false;
    await page.click(page.button(PREPARE));
    page.http.expectNone(NEXT);
  });

  it('is offered near the end too, and where the template is said to stay', async () => {
    const page = await openPlan({
      ...running,
      ending: { period: 'Notice', endsInDays: 3, completesOn: '2026-07-03', unfinished: [] },
    });
    for (const part of ['app-end-card', '.facts']) {
      expect(page.button(PREPARE, page.el.querySelector(part)!)).toBeDefined();
    }
    await page.click(page.el.querySelector<HTMLElement>('app-page-header [aria-haspopup=menu]'));
    expect(menuItems().map(words)).toContain(PREPARE);
    expect(facts(page).textContent).toContain('iep.templateStays');
  });

  it('is offered on the screen where only the Age range of an Active IEP can be changed', async () => {
    const page = await openIep('/iep/ieps/i1/set-up');
    page.http.expectOne(IEP).flush(running);
    await page.render();
    expect(page.el.textContent).toContain('iep.templateStays');
    await page.click(page.button(PREPARE));
    page.http.expectOne(NEXT);
  });

  it('is not offered to who may not', async () => {
    const page = await openPlan(activated);
    expect(page.button(PREPARE)).toBeUndefined();
  });

  it('leads to the Draft that is there already', async () => {
    const page = await openPlan(running);
    await page.click(page.button(PREPARE));
    page.http
      .expectOne(NEXT)
      .flush({ code: 'iep.new_draft.draft_exists', draftIepId: 'i8' }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush({ ...activated });
    await page.render();
    const alert = page.el.querySelector<HTMLElement>('[role=alert]')!;
    expect(alert.textContent).toContain('iep.errors.new_draft.draft_exists');
    expect(page.button(PREPARE)).toBeUndefined();
    await page.click(page.link('iep.list.openDraft', alert));
    expect(page.router.url).toBe('/iep/ieps/i8');
    page.http.expectOne(`${API}/ieps/i8`).flush(readOnly({ ...started, id: 'i8' }));
    await page.render();
    // It was said about the other IEP.
    expect(page.el.querySelector('[role=alert]')).toBeNull();
  });

  it('is offered in the list, on the Active IEP', async () => {
    const page = await openList([
      { ...summary, status: 'Active', canPrepareNext: true },
      { ...summary, id: 'i0', status: 'Completed' },
    ]);
    expect(page.el.querySelectorAll('.card button')).toHaveLength(1);
    await page.click(page.button(PREPARE));
    page.http.expectOne(NEXT).flush({ ...draft, id: 'i7' });
    await page.render();
    expect(page.router.url).toBe('/iep/ieps/i7');
  });
});

describe('a Draft that was prepared from another IEP', () => {
  const card = (p: Page) => p.el.querySelector<HTMLElement>('app-carried-over-card')!;

  it('says to every reader which IEP that was', async () => {
    const page = await openPlan(readOnly(next()));
    expect(valueOf(facts(page), 'iep.next.preparedFrom')).toBe(
      'iep.next.link 12/03/2026 25/06/2026',
    );
    expect(facts(page).querySelector('app-iep-link a')!.getAttribute('href')).toBe('/iep/ieps/i0');
    expect(card(page).querySelector('section')).toBeNull();
  });

  it('says nothing of it when it came from none', async () => {
    const page = await openPlan(started);
    expect(valueOf(facts(page), 'iep.next.preparedFrom')).toBeUndefined();
    expect(card(page).querySelector('section')).toBeNull();
  });

  it('names what a Supervisor has to settle, and leads to each part', async () => {
    const text = (name: string) => ({ ar: name, en: name });
    const section = { ...addedSection, hasEntry: true, canRemove: false };
    const iep = next([
      { kind: 'SessionServiceProvider', id: 'v1', name: text('Speech therapy') },
      { kind: 'SupportServiceResponsible', id: 'w1', name: text('Social support') },
      { kind: 'BehaviourResponsible', id: 'b1', name: text('Shouts') },
      { kind: 'TransitionActionResponsible', id: 'x1', name: text('Visit') },
      { kind: 'AgeRange', id: null, name: text('Early years') },
    ]);
    const page = await openPlan({
      ...iep,
      services: { ...iep.services, sessionServices: [speech], supportServices: [social] },
      sections: {
        ...noSections,
        behaviourPlan: {
          section,
          entries: [
            {
              id: 'b1',
              behaviour: 'Shouts',
              likelyReason: 'Attention',
              strategies: [],
              replacementBehaviour: 'Asks',
              whatToDo: 'Wait',
              responsible: sara,
              objective: null,
            },
          ],
        },
        transitionPlan: {
          section,
          type: 'Work',
          expectedDate: '2999-05-01',
          actions: [
            {
              id: 'x1',
              description: 'Visit',
              responsible: sara,
              dueDate: '2999-04-01',
              isDone: false,
              doneAt: null,
              doneBy: null,
            },
          ],
        },
      },
    } as Iep);
    const settle = card(page).querySelector('app-place-list')!;
    expect([...settle.querySelectorAll('li')].map(words)).toEqual([
      'iep.carriedOver.settle.SessionServiceProvider Speech therapy',
      'iep.carriedOver.settle.SupportServiceResponsible Social support',
      'iep.carriedOver.settle.BehaviourResponsible Shouts',
      'iep.carriedOver.settle.TransitionActionResponsible Visit',
      'iep.carriedOver.settle.AgeRange Early years',
    ]);
    const places = [];
    for (const lead of settle.querySelectorAll<HTMLElement>('button')) {
      await page.click(lead);
      places.push(words(document.activeElement));
    }
    expect(places).toEqual(['Speech therapy', 'Social support', 'Shouts', 'Visit']);
    expect(settle.querySelector('a')!.getAttribute('href')).toBe('/iep/ieps/i1/set-up');
  });

  it('names a service that has ended by the start of this IEP, and leads to it', async () => {
    const text = (name: string) => ({ ar: name, en: name });
    const iep = next([
      { kind: 'SessionServiceEnds', id: 'v1', name: text('Speech therapy') },
      { kind: 'SupportServiceEnds', id: 'w1', name: text('Social support') },
    ]);
    const page = await openPlan({
      ...iep,
      services: {
        ...iep.services,
        sessionServices: [{ ...speech, endDate: '2026-03-01', hasEnded: true }],
        supportServices: [{ ...social, endDate: '2026-03-01', hasEnded: true }],
      },
    });
    const settle = card(page).querySelector('app-place-list')!;
    expect([...settle.querySelectorAll('li')].map(words)).toEqual([
      'iep.carriedOver.settle.SessionServiceEnds Speech therapy',
      'iep.carriedOver.settle.SupportServiceEnds Social support',
    ]);
    const [session, support] = settle.querySelectorAll('button');
    await page.click(session);
    expect(document.activeElement!.id).toBe('part-v1');
    await page.click(support);
    expect(document.activeElement!.id).toBe('part-w1');
  });

  it('tells what did not come along, which is nothing to do', async () => {
    const page = await openPlan(
      next([
        { kind: 'LeftOutSessionService', id: null, name: { ar: 'نطق', en: 'Speech' } },
        { kind: 'LeftOutAccommodation', id: null, name: { ar: 'وقت', en: 'Longer time' } },
      ]),
    );
    expect(card(page).querySelector('app-place-list')).toBeNull();
    expect(card(page).textContent).not.toContain('iep.carriedOver.settle.title');
    expect([...card(page).querySelectorAll('li')].map(words)).toEqual([
      'iep.carriedOver.leftOut.LeftOutSessionService Speech',
      'iep.carriedOver.leftOut.LeftOutAccommodation Longer time',
    ]);
  });

  it('is not broken by kinds that it does not know', async () => {
    const page = await openPlan(
      next([
        { kind: 'LeftOutToy', id: null, name: { ar: null, en: 'Blocks' } },
        { kind: 'Something', id: null, name: { ar: null, en: 'New' } },
      ]),
    );
    expect([...card(page).querySelectorAll('li')].map(words)).toEqual([
      'iep.carriedOver.settle.other New',
      'iep.carriedOver.leftOut.other Blocks',
    ]);
    expect(card(page).querySelector('li button, li a')).toBeNull();
  });

  it('has no list when there is nothing to settle', async () => {
    const page = await openPlan(next());
    expect(card(page).textContent).toContain('iep.carriedOver.preparedFrom');
    expect(card(page).querySelector('ul')).toBeNull();
  });
});

describe('the objectives that go on', () => {
  const OPEN = 'iep.carriedOver.objectives.open';
  const MORE = 'iep.carriedOver.objectives.more';
  const NONE = 'iep.carriedOver.objectives.none';
  const SEND = 'iep.carriedOver.objectives.send';
  const card = (p: Page) => p.el.querySelector<HTMLElement>('app-carried-over-card')!;

  const reads: ObjectiveToCarry = {
    id: 'e1',
    performance: objective.performance,
    condition: objective.condition,
    criterion: objective.criterion,
    domain: entry('acd', 'الأكاديمي', 'Academic'),
    subject: entry('ar', 'لغتي', 'Arabic language'),
    status: 'NotStarted',
    stop: null,
    isTicked: true,
    measurementType: 'Rating',
    unit: null,
    direction: null,
    target: 10,
    baseline: 4,
    baselineOn: '2026-03-02',
    responsible: mona,
    points: [{ ar: 'كلمة', en: 'A word' }],
    objectiveId: null,
  };
  const counts: ObjectiveToCarry = {
    ...reads,
    id: 'e2',
    performance: { ar: null, en: 'Counts' },
    responsible: null,
  };
  const stopped: ObjectiveToCarry = {
    ...reads,
    id: 'e3',
    performance: { ar: null, en: 'Writes' },
    status: 'Stopped',
    stop: { reason: 'Too hard', by: sara, at: '2026-04-01T08:00:00Z' },
    isTicked: false,
  };
  const here: ObjectiveToCarry = {
    ...reads,
    id: 'e4',
    performance: { ar: null, en: 'Draws' },
    isTicked: false,
    objectiveId: 'o1',
  };
  const offer = (objectives: ObjectiveToCarry[], chosenAt: string | null = null): IepCarryOver => ({
    preparedFrom: from,
    objectivesChosenAt: chosenAt,
    objectives,
  });
  const line = (name: string) =>
    [...dialog()!.querySelectorAll<HTMLElement>('.offered')].find((l) =>
      l.textContent!.includes(name),
    )!;
  const isTicked = (name: string) => checkboxOf(dialog()!, name).checked;

  async function openTicklist(iep: Iep, answer: IepCarryOver) {
    const page = await openPlan(iep);
    page.http.expectNone(CARRY);
    await page.click(page.button(iep.carriedOver!.objectivesChosenAt ? MORE : OPEN, card(page)));
    page.http.expectOne(CARRY).flush(answer);
    await page.render();
    return page;
  }

  it('are asked for plainly, and the list is read when a Supervisor opens it', async () => {
    await openTicklist(next(), offer([reads, counts, stopped, here]));
    expect(dialog()!.textContent).toContain('iep.carriedOver.objectives.noMastered');
    expect(['Reads ten words', 'Counts', 'Writes', 'Draws'].map(isTicked)).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(checkboxOf(dialog()!, 'Draws').disabled).toBe(true);
    expect(line('Draws').textContent).toContain('iep.carriedOver.objectives.onTheIep');

    const first = line('Reads ten words');
    expect(valueOf(first, 'iep.objectives.condition')).toBe('From cards');
    expect(valueOf(first, 'iep.offer.goal')).toBe('Academic · Arabic language');
    expect(valueOf(first, 'iep.objectives.baseline')).toBe('4 / 10 · 02/03/2026');
    expect(valueOf(first, 'iep.objectives.target')).toBe('10 / 10');
    expect(valueOf(first, 'iep.objectives.responsible')).toBe('Mona');
    expect(valueOf(line('Counts'), 'iep.objectives.responsible')).toBe('iep.objectives.nobody');
    expect(line('Writes').textContent).toContain('iep.carriedOver.objectives.stopped');
    expect(valueOf(line('Writes'), 'iep.objectives.stopReason')).toMatch(
      /^Too hard ?Sara · 01\/04\/2026$/,
    );
  });

  it('are sent as they are ticked, and the question is then answered', async () => {
    const page = await openTicklist(next(), offer([reads, counts, stopped, here]));
    await page.click(checkboxOf(dialog()!, 'Counts'));
    await page.click(checkboxOf(dialog()!, 'Writes'));
    await page.click(page.button(SEND, dialog()!));
    const post = page.http.expectOne(CARRY);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    expect(post.request.body).toEqual({ objectiveIds: ['e1', 'e3'] });
    post.flush({ ...next([], { objectivesChosenAt: answered }), version: 7 });
    await page.render();
    await dialogGone(page);
    expect(document.activeElement!.id).toBe('carried-over-title');
    expect(card(page).textContent).not.toContain('iep.carriedOver.objectives.question');
    expect(page.button(MORE, card(page))).toBeDefined();
  });

  it('can be none, which is an answer and not the same as closing', async () => {
    const page = await openTicklist(next(), offer([reads]));
    await page.click(page.button('common.cancel', dialog()!));
    await dialogGone(page);
    page.http.expectNone(CARRY);
    expect(page.button(OPEN, card(page))).toBeDefined();

    await page.click(page.button(OPEN, card(page)));
    page.http.expectOne(CARRY).flush(offer([reads]));
    await page.render();
    await page.click(page.button(NONE, dialog()!));
    expect(page.http.expectOne(CARRY).request.body).toEqual({ objectiveIds: [] });
  });

  it('can still be answered when there is none to offer', async () => {
    const page = await openTicklist(next(), offer([]));
    expect(dialog()!.textContent).toContain('iep.carriedOver.objectives.empty');
    expect(whyNot(page.button(SEND, dialog()!)!)).toBe('common.nothingChosen');
    expect(canBePressed(page.button(NONE, dialog()!)!)).toBe(true);
  });

  it('can be added to later, with nothing ticked that was left out before', async () => {
    const page = await openTicklist(
      next([], { objectivesChosenAt: answered }),
      offer([reads, here], answered),
    );
    expect(isTicked('Reads ten words')).toBe(false);
    expect(page.button(NONE, dialog()!)).toBeUndefined();
    expect(whyNot(page.button(SEND, dialog()!)!)).toBe('common.nothingChosen');
    await page.click(checkboxOf(dialog()!, 'Reads ten words'));
    await page.click(page.button(SEND, dialog()!));
    expect(page.http.expectOne(CARRY).request.body).toEqual({ objectiveIds: ['e1'] });
  });

  it('are read again after a refusal, and what was ticked stays', async () => {
    const page = await openTicklist(next(), offer([reads, counts, stopped]));
    await page.click(checkboxOf(dialog()!, 'Writes'));
    await page.click(page.button(SEND, dialog()!));
    page.http.expectOne(CARRY).flush({ code: 'iep.carry_over.mastered' }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush({ ...next(), version: 9 });
    await page.render();
    page.http.expectOne(ACTIVATION);
    page.http.expectOne(CARRY).flush(offer([reads, stopped]));
    await page.render();
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.errors.carry_over.mastered');
    expect(isTicked('Writes')).toBe(true);
    await page.click(page.button(SEND, dialog()!));
    const again = page.http.expectOne(CARRY);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toEqual({ objectiveIds: ['e1', 'e3'] });
  });

  it('ask before the page is left with something ticked', async () => {
    const page = await openTicklist(next(), offer([reads]));
    await page.click(checkboxOf(dialog()!, 'Reads ten words'));
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });

  it('are not spoken of after a re-diagnosis', async () => {
    const page = await openPlan(next([], { offersObjectives: false }));
    expect(card(page).textContent).toContain('iep.carriedOver.preparedFrom');
    expect(card(page).textContent).not.toContain('iep.carriedOver.objectives');
  });
});

describe('reopening an IEP', () => {
  const REOPEN = `${IEP}/reopen`;
  const OPEN = 'iep.reopen.open';
  const SEND = 'iep.reopen.send';
  const ended: Iep = { ...completed, canReopen: true };

  it('needs a reason and an end date from today on, and says what comes back and what does not', async () => {
    const page = await openPlan(ended);
    await page.click(page.button(OPEN, page.el.querySelector('app-end-card')!));
    expect(dialog()!.textContent).toContain('iep.reopen.comesBack');
    expect(dialog()!.textContent).toContain('iep.reopen.sessions');
    expect(dialog()!.textContent).toContain('iep.reopen.staysRejected');
    expect(dialog()!.textContent).toContain('iep.reopen.finalReport');
    await page.click(page.button(SEND, dialog()!));
    expect(dialog()!.textContent!.match(/validation\.required/g)).toHaveLength(2);
    await typeIn(page, 'reopen-reason', ' Too early ');
    await typeIn(page, 'reopen-end-date', '2020-01-01');
    await page.click(page.button(SEND, dialog()!));
    expect(dialog()!.textContent).toContain('iep.reopen.dateInPast');
    page.http.expectNone(REOPEN);
    await typeIn(page, 'reopen-end-date', '2999-01-31');
    await page.click(page.button(SEND, dialog()!));
    const post = page.http.expectOne(REOPEN);
    expect(post.request.headers.get('If-Match')).toBe('"8"');
    expect(post.request.body).toEqual({ reason: 'Too early', endDate: '2999-01-31' });
    post.flush({ ...activated, endDate: '2999-01-31', version: 9 });
    await page.render();
    await dialogGone(page);
    await page.render();
    expect(valueOf(facts(page), 'iep.status')).toBe('iep.statuses.Active');
    expect(document.activeElement!.id).toBe('about-title');
  });

  it('is not offered to who may not', async () => {
    const page = await openPlan(completed);
    expect(page.button(OPEN)).toBeUndefined();
  });

  it('gives way when another IEP is Active by now, and the page says so', async () => {
    const page = await openPlan(ended);
    await page.click(page.button(OPEN));
    await typeIn(page, 'reopen-reason', 'Too early');
    await typeIn(page, 'reopen-end-date', '2999-01-31');
    await page.click(page.button(SEND, dialog()!));
    page.http
      .expectOne(REOPEN)
      .flush({ code: 'iep.activation.another_active', activeIepId: 'i9' }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush(completed);
    await page.render();
    await dialogGone(page);
    expect(words(page.el.querySelector('[role=alert]'))).toBe(
      'iep.errors.activation.another_active',
    );
  });

  it('keeps what was typed after a conflict', async () => {
    const page = await openPlan(ended);
    await page.click(page.button(OPEN));
    await typeIn(page, 'reopen-reason', 'Too early');
    await typeIn(page, 'reopen-end-date', '2999-01-31');
    await page.click(page.button(SEND, dialog()!));
    page.http.expectOne(REOPEN).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...ended, version: 9 });
    await page.render();
    await page.click(page.button(SEND, dialog()!));
    const again = page.http.expectOne(REOPEN);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body.reason).toBe('Too early');
  });

  const inList = { ...summary, status: 'Completed', canReopen: true };

  it('is offered in the list, which reads the IEP first and opens it afterwards', async () => {
    const page = await openList([inList]);
    await page.click(page.button(OPEN));
    expect(whyNot(page.button(SEND, dialog()!)!)).toBe('common.loading');
    page.http.expectOne(IEP).flush(ended);
    await page.render();
    await typeIn(page as Opened, 'reopen-reason', 'Too early');
    await typeIn(page as Opened, 'reopen-end-date', '2999-01-31');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/ieps/i5');
    expect(page.asked).toHaveLength(1);
    await page.click(page.button(SEND, dialog()!));
    const post = page.http.expectOne(REOPEN);
    expect(post.request.headers.get('If-Match')).toBe('"8"');
    post.flush({ ...activated, version: 9 });
    await page.render();
    await dialogGone(page as Opened);
    await page.render();
    expect(page.router.url).toBe('/iep/ieps/i1');
  });

  it('says in the list why it was refused, and reads the list again', async () => {
    const page = await openList([inList]);
    await page.click(page.button(OPEN));
    page.http.expectOne(IEP).flush(ended);
    await page.render();
    await typeIn(page as Opened, 'reopen-reason', 'Too early');
    await typeIn(page as Opened, 'reopen-end-date', '2999-01-31');
    await page.click(page.button(SEND, dialog()!));
    page.http.expectOne(REOPEN).flush({ code: 'iep.activation.another_active' }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush(completed);
    await page.render();
    await dialogGone(page as Opened);
    page.http.expectOne(LIST).flush([{ ...inList, canReopen: false }]);
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe(
      'iep.errors.activation.another_active',
    );
    expect(page.button(OPEN)).toBeUndefined();
  });

  it('changes nothing in the list when the dialog is only closed', async () => {
    const page = await openList([inList]);
    await page.click(page.button(OPEN));
    page.http.expectOne(IEP).flush(ended);
    await page.render();
    await page.click(page.button('iep.ending.keep', dialog()!));
    await dialogGone(page as Opened);
    page.http.expectNone(LIST);
  });
});

describe('an IEP that ended because the next one was activated', () => {
  it('says so beside who did it', async () => {
    const page = await openPlan({
      ...completed,
      ended: { ...completed.ended!, how: 'NextActivated' },
    });
    const end = page.el.querySelector('app-end-card')!;
    expect(valueOf(end, 'iep.history.fields.how')).toBe('iep.ended.how.NextActivated');
    expect(valueOf(end, 'iep.ended.by')).toBe('Sara');
  });
});

describe('deleting a Draft', () => {
  const DELETE = `${IEP}/delete`;
  const SEND = 'iep.deletion.send';
  const mistake: Iep = { ...started, canDelete: true };

  async function openDialog(iep: Iep = mistake) {
    const page = await openPlan(iep);
    await fromMenu(page, 'iep.deletion.open');
    return page;
  }

  it('sits in the menu beside cancelling, and not among the main buttons', async () => {
    const page = await openPlan(mistake);
    expect(page.button('iep.deletion.open')).toBeUndefined();
    const menu = page.el.querySelector<HTMLElement>('app-page-header [aria-haspopup=menu]');
    expect(words(menu)).toContain('iep.ending.menuOfDraftOrDelete');
    await page.click(menu);
    expect(menuItems().map(words)).toEqual(['iep.ending.cancel.open', 'iep.deletion.open']);
  });

  it('needs a reason, says who reads it, and leads to the list of the student', async () => {
    const page = await openDialog();
    expect(dialog()!.textContent).toContain('iep.deletion.whatItDoes');
    expect(dialog()!.textContent).toContain('iep.deletion.orCancel');
    expect(dialog()!.textContent).toContain('iep.deletion.reasonHint');
    await page.click(page.button(SEND, dialog()!));
    expect(dialog()!.textContent).toContain('validation.required');
    page.http.expectNone(DELETE);
    await typeIn(page, 'delete-reason', ' Wrong student ');
    await page.click(page.button(SEND, dialog()!));
    const post = page.http.expectOne(DELETE);
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    expect(post.request.body).toEqual({ reason: 'Wrong student' });
    post.flush(null, { status: 204, statusText: 'No Content' });
    await page.render();
    await dialogGone(page);
    await page.render();
    expect(page.router.url).toBe('/iep/students/s1');
    // Nothing unsaved is left to ask about.
    expect(page.asked).toEqual([]);
  });

  it('is there on the first screen too', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush({ ...draft, canDelete: true });
    await page.render();
    page.http.expectOne(SET_UP);
    await fromMenu(page, 'iep.deletion.open');
    expect(dialog()!.querySelector('#delete-reason')).not.toBeNull();
  });

  it('names what keeps the Draft, and offers to cancel it', async () => {
    const page = await openDialog();
    await typeIn(page, 'delete-reason', 'Wrong student');
    await page.click(page.button(SEND, dialog()!));
    page.http
      .expectOne(DELETE)
      .flush({ code: 'iep.deletion.in_use', keeps: ['Attachment', 'Review', 'Toy'] }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush({ ...started, version: 7 });
    await page.render();
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.errors.deletion.in_use');
    expect([...dialog()!.querySelectorAll('li')].map(words)).toEqual([
      'iep.deletion.keeps.Attachment',
      'iep.deletion.keeps.Review',
      'iep.deletion.keeps.other',
    ]);
    expect(whyNot(page.button(SEND, dialog()!)!)).toBe('iep.deletion.blocked');
    await page.click(page.button('iep.ending.cancel.open', dialog()!));
    for (let i = 0; i < 100 && !document.querySelector('#cancel-reason'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      await page.render();
    }
    expect(document.querySelector('#cancel-reason')).not.toBeNull();
  });

  it('gives way when somebody else activated it first', async () => {
    const page = await openDialog();
    await typeIn(page, 'delete-reason', 'Wrong student');
    await page.click(page.button(SEND, dialog()!));
    page.http.expectOne(DELETE).flush({ code: 'iep.deletion.draft_only' }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush(activated);
    await page.render();
    await dialogGone(page);
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.deletion.draft_only');
  });

  it('is told apart from cancelling where a Draft is cancelled', async () => {
    const page = await openPlan(mistake);
    await fromMenu(page, 'iep.ending.cancel.open');
    expect(dialog()!.textContent).toContain('iep.ending.cancel.orDelete');
  });
});

describe('a student without any IEP left', () => {
  const NEW = 'iep.list.newDraft.open';
  const CAN = `${LIST}/new-draft`;

  it('can get a new Draft from the empty list', async () => {
    const page = await openList([]);
    page.http.expectOne(CAN).flush({ canMake: true });
    await page.render();
    await page.click(page.button(NEW));
    page.http.expectOne({ method: 'POST', url: LIST }).flush({ ...draft, id: 'i7' });
    await page.render();
    expect(page.router.url).toBe('/iep/ieps/i7');
  });

  it('is offered none when none can be made', async () => {
    const page = await openList([]);
    page.http.expectOne(CAN).flush({ canMake: false });
    await page.render();
    expect(page.button(NEW)).toBeUndefined();
  });

  it('can be asked about again when that failed', async () => {
    const page = await openList([]);
    page.http.expectOne(CAN).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry'));
    page.http.expectOne(CAN).flush({ canMake: true });
    await page.render();
    expect(page.button(NEW)).toBeDefined();
  });

  it('is the only case in which the list asks for it', async () => {
    const page = await openList([summary]);
    page.http.expectNone(CAN);
  });
});

describe('the history of the next IEP and of a reopening', () => {
  it('has both in words', async () => {
    const value = (text: string) => ({ value: text, ar: null, en: null });
    const both = (en: string) => ({ value: null, ar: en, en });
    const line = (kind: HistoryItem['kind'], id: string, changes: object[]) =>
      ({ id, kind, by: sara, at: '2026-06-01T08:00:00Z', changes }) as HistoryItem;
    const change = (
      field: string,
      before: object | null,
      after: object | null,
      of: object | null,
    ) => ({
      field,
      before,
      after,
      of,
    });
    const page = await openPlan(activated, [
      line('Reopened', 'h1', [
        change('status', value('Cancelled'), value('Active'), null),
        change('endDate', value('2026-06-25'), value('2026-08-31'), null),
        change('endedOn', value('2026-06-01'), null, null),
        change('how', value('Cancelled'), null, null),
        change('cancelReason', value('By mistake'), null, null),
        change('reason', null, value('Too early'), null),
      ]),
      line('ObjectivesCarriedOver', 'h2', []),
      line('ObjectivesCarriedOver', 'h3', [
        change('target', null, value('10'), both('Reads')),
        change('responsible', null, both('Mona'), both('Reads')),
      ]),
      line('Created', 'h4', [
        change('preparedFrom', null, value('2026-03-12'), null),
        change('leftOutSessionService', both('Speech'), null, null),
      ]),
      line('Completed', 'h5', [change('how', null, value('NextActivated'), null)]),
    ]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map(words);
    expect(lines[0]).toContain('iep.history.fields.endedOn: 01/06/2026');
    expect(lines[0]).toContain('iep.history.fields.how: iep.ended.how.Cancelled');
    expect(lines[0]).toContain('iep.history.fields.cancelReason: By mistake');
    expect(lines[0]).toContain('iep.history.fields.reason: Too early');
    expect(lines[0]!.match(/iep\.history\.change/g)).toHaveLength(2);
    expect(lines[1]).toContain('iep.history.noObjectiveChosen');
    expect(lines[2]).toContain('iep.history.fields.target · Reads: 10');
    expect(lines[2]).toContain('iep.history.fields.responsible · Reads: Mona');
    expect(lines[2]).not.toContain('iep.history.noObjectiveChosen');
    expect(lines[3]).toContain('iep.history.fields.preparedFrom: 12/03/2026');
    expect(lines[3]).toContain('iep.history.fields.leftOutSessionService: Speech');
    expect(lines[4]).toContain('iep.history.fields.how: iep.ended.how.NextActivated');
  });
});

/** The fragment of an objective is what an address leads to, so no other part may have it. */
it('gives a service another place than an objective with the same id', async () => {
  const page = await openPlan({
    ...started,
    services: { ...started.services, sessionServices: [{ ...speech, id: 'o1' }] },
  });
  expect(page.el.querySelectorAll(`#${objectiveFragment('o1')}`)).toHaveLength(1);
  page.http.expectNone(HISTORY);
});
