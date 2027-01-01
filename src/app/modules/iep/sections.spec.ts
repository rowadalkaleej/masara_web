import { TestBed } from '@angular/core/testing';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { HistoryChange, HistoryItem, Iep, IepObjective } from './data-access/models';
import {
  IepBehaviour,
  IepConsultation,
  IepDoneMark,
  IepFamilyPractice,
  IepSections,
  IepTransitionAction,
} from './data-access/section-models';
import {
  addedSection,
  entry,
  hiddenSection,
  mona,
  noSections,
  objective,
  readOnly,
  sara,
  started,
} from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import { Opened, choose, typeIn } from './testing/page-actions';

const goal = started.academicServices[0];
const shownSection = { ...addedSection, hasEntry: true, canRemove: false };
/** Words a minute: a Quantity objective of the IEP, beside the rating `o1`. */
const quantity: IepObjective = {
  ...objective,
  id: 'o2',
  performance: { ar: null, en: 'Stays seated' },
  measurementType: 'Quantity',
  unit: { ar: 'دقائق', en: 'minutes' },
  direction: 'HigherIsBetter',
  points: [],
};
const withSections = (
  sections: Partial<IepSections>,
  extra: Partial<Iep> = {},
  objectives: IepObjective[] = [objective, quantity],
): Iep => ({
  ...started,
  academicServices: [{ ...goal, objectives }],
  sections: { ...noSections, ...sections },
  ...extra,
});
const active = { status: 'Active' as const };

const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const card = (p: Opened, name: string) => p.el.querySelector<HTMLElement>(`app-${name}-card`)!;
const entries = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('app-section-entry')];
const alertOf = (root: ParentNode) => root.querySelector('[role=alert]')?.textContent;
const valueOf = (root: ParentNode, label: string) => {
  const dt = [...root.querySelectorAll('dt')].find((e) => e.textContent!.trim() === label);
  return dt?.nextElementSibling ? words(dt.nextElementSibling) : undefined;
};
const refuse = (code: string, status = 409) => [{ code }, { status, statusText: 'No' }] as const;

afterEach(() => {
  vi.useRealTimers();
  document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
});

describe('the optional sections on the page of an IEP', () => {
  const part = (p: Opened) => p.el.querySelector<HTMLElement>('app-optional-sections')!;
  const oneAdded = withSections({
    behaviourPlan: { section: addedSection, entries: [] },
  });

  it('are hidden until a Supervisor adds one, all from one place', async () => {
    const page = await openPlan(withSections({}));
    expect(part(page).querySelectorAll('.card')).toHaveLength(1);
    expect(part(page).querySelectorAll('button')).toHaveLength(4);
    await page.click(page.button('iep.sections.add.BehaviourPlan'));
    const post = page.http.expectOne(`${IEP}/sections`);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    expect(post.request.body).toEqual({ section: 'BehaviourPlan' });
    post.flush({ ...oneAdded, version: 7 });
    await page.render();
    expect(card(page, 'behaviour-plan')).not.toBeNull();
    expect(page.button('iep.sections.add.BehaviourPlan')).toBeUndefined();
    expectFocusOn('iep.sections.names.BehaviourPlan');
  });

  it('take no room at all for who only reads', async () => {
    const page = await openPlan(readOnly(withSections({})));
    expect(words(part(page))).toBe('');
  });

  it('can be hidden again only while the API allows it', async () => {
    const page = await openPlan(
      withSections({
        behaviourPlan: { section: addedSection, entries: [] },
        familyRole: { ...noSections.familyRole, section: shownSection },
      }),
    );
    expect(page.button('iep.sections.hide', card(page, 'family-role'))).toBeUndefined();
    await page.click(page.button('iep.sections.hide', card(page, 'behaviour-plan')));
    const gone = page.http.expectOne(`${IEP}/sections/BehaviourPlan`);
    expect(gone.request.method).toBe('DELETE');
    gone.flush(withSections({}, { version: 7 }));
    await page.render();
    expect(card(page, 'behaviour-plan')).toBeNull();
    expectFocusOn('iep.sections.title');
  });

  it('say in the section why it cannot be hidden', async () => {
    const page = await openPlan(oneAdded);
    await page.click(page.button('iep.sections.hide'));
    page.http.expectOne(`${IEP}/sections/BehaviourPlan`).flush(...refuse('iep.sections.not_empty'));
    await page.render();
    page.http.expectOne(IEP).flush({ ...oneAdded, version: 9 });
    await page.render();
    expect(alertOf(card(page, 'behaviour-plan'))).toContain('iep.errors.sections.not_empty');
  });

  it('say on a Draft that a required one is needed before activation, but not the consultation', async () => {
    const required = {
      ...hiddenSection,
      state: 'Required' as const,
      isShown: true,
      canAdd: false,
    };
    const all: IepSections = {
      behaviourPlan: { ...noSections.behaviourPlan, section: required },
      transitionPlan: { ...noSections.transitionPlan, section: { ...required, hasEntry: true } },
      familyRole: { ...noSections.familyRole, section: required },
      consultation: { ...noSections.consultation, section: required },
    };
    const page = await openPlan(withSections(all));
    const marked = (name: string) => card(page, name).textContent!.includes('iep.sections.needed');
    expect(marked('behaviour-plan')).toBe(true);
    expect(marked('transition-plan')).toBe(false);
    expect(marked('family-role')).toBe(true);
    // None can be logged before the activation, so it is not asked for.
    expect(marked('consultation')).toBe(false);
    expect(part(page).querySelector('.to-add')).toBeNull();
  });
});

describe('the behaviour plan', () => {
  const PLAN = `${IEP}/behaviour-plan`;
  const old = entry('st0', 'قديمة', 'Old strategy');
  const leaves: IepBehaviour = {
    id: 'b1',
    behaviour: 'Leaves his seat',
    likelyReason: 'Avoidance',
    strategies: [old],
    responsible: sara,
    replacementBehaviour: 'Asks for a break',
    whatToDo: 'Offer the card',
    objective: { id: 'o2', performance: quantity.performance, status: null, isPending: false },
  };
  const withPlan = (behaviours: IepBehaviour[], extra: Partial<Iep> = {}) =>
    withSections(
      {
        behaviourPlan: {
          section: behaviours.length ? shownSection : addedSection,
          entries: behaviours,
        },
      },
      extra,
    );
  const strategy = (id: string, nameEn: string, isActive = true) => ({
    ...entry(id, nameEn, nameEn),
    isActive,
    isEffectivelyActive: isActive,
  });
  /** The picker waits a moment before it asks, and asks for the names of what is chosen by itself. */
  const answerStrategies = async (p: Opened, list: object[]) => {
    for (let i = 0; i < 100; i++) {
      const asked = p.http.match((r) => r.url === '/api/v1/catalog/teaching-strategies/lookup');
      for (const request of asked) request.flush(list);
      if (asked.some((r) => !r.request.params.has('ids'))) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await p.render();
  };

  it('marks a responsible person without access, as after a move of the student', async () => {
    const [member] = started.careTeam;
    const page = await openPlan(
      withPlan([{ ...leaves, responsible: mona }], {
        careTeam: [{ ...member, user: mona, hasAccess: false }],
      }),
    );
    expect(valueOf(card(page, 'behaviour-plan'), 'iep.behaviour.responsible')).toBe(
      'Mona iep.careTeam.noAccess',
    );
  });

  it('gets an entry with everything about one target behaviour', async () => {
    const page = await openPlan(withPlan([]));
    const plan = card(page, 'behaviour-plan');
    expect(plan.textContent).toContain('iep.behaviour.empty');
    await page.click(page.button('iep.behaviour.add'));
    expect(document.activeElement!.id).toBe('behaviour-new');
    await answerStrategies(page, [strategy('st1', 'Modelling')]);
    await page.click(page.button('common.save', plan));
    page.http.expectNone(PLAN);
    // All but the link is required.
    expect(plan.textContent!.split('validation.required')).toHaveLength(7);
    await typeIn(page, 'behaviour-new', ' Leaves his seat ');
    await choose(page, 'likely-reason-new', 'iep.behaviour.reasons.Avoidance');
    await choose(page, 'behaviour-responsible-new', 'Mona');
    document.querySelector('#strategies-new')!.dispatchEvent(new Event('focusin'));
    await page.render();
    await page.click(document.querySelector<HTMLElement>('mat-option[data-code=ST1]'));
    await typeIn(page, 'replacement-new', 'Asks for a break');
    await typeIn(page, 'what-to-do-new', 'Offer the card');
    await page.click(document.getElementById('behaviour-objective-new'));
    const measures = document.querySelectorAll<HTMLElement>(
      '#behaviour-objective-new-panel mat-option',
    );
    // Only a quantity measures a behaviour.
    expect([...measures].map(words)).toEqual(['iep.behaviour.noObjective', 'Stays seated']);
    await page.click(measures[1]);
    await page.click(page.button('common.save', plan));
    const post = page.http.expectOne(PLAN);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    expect(post.request.body).toEqual({
      behaviour: 'Leaves his seat',
      likelyReason: 'Avoidance',
      strategyIds: ['st1'],
      responsibleId: 'u2',
      replacementBehaviour: 'Asks for a break',
      whatToDo: 'Offer the card',
      objectiveId: 'o2',
    });
    post.flush(withPlan([leaves], { version: 7 }));
    await page.render();
    const [row] = entries(plan);
    expect(valueOf(row, 'iep.behaviour.likelyReason')).toBe('iep.behaviour.reasons.Avoidance');
    expect(valueOf(row, 'iep.behaviour.objective')).toBe('Stays seated');
    expect(plan.querySelector('form')).toBeNull();
  });

  it('is edited where it stands, and keeps a strategy, a person and an objective that can no longer be chosen', async () => {
    const stopped = { ...leaves, objective: { ...leaves.objective!, status: 'Stopped' as const } };
    const page = await openPlan(
      withSections({ behaviourPlan: { section: shownSection, entries: [stopped] } }, active, [
        objective,
        { ...quantity, status: 'Stopped' },
      ]),
    );
    const plan = card(page, 'behaviour-plan');
    expect(valueOf(plan, 'iep.behaviour.objective')).toContain('iep.objectives.statuses.Stopped');
    await page.click(page.button('iep.edit', plan));
    await answerStrategies(page, [strategy('st0', 'Old strategy', false)]);
    await typeIn(page, 'what-to-do-b1', 'Offer the red card');
    await page.click(page.button('common.save', plan));
    const put = page.http.expectOne(`${PLAN}/b1`);
    expect(put.request.method).toBe('PUT');
    // Sara is not on the care team.
    expect(put.request.body).toMatchObject({
      whatToDo: 'Offer the red card',
      strategyIds: ['st0'],
      responsibleId: 'u1',
      objectiveId: 'o2',
    });
    put.flush(withPlan([{ ...leaves, whatToDo: 'Offer the red card' }], { version: 7 }));
    await page.render();
    expectFocusOn('Leaves his seat');
  });

  it('keeps what was typed when somebody else was faster', async () => {
    const page = await openPlan(withPlan([leaves]));
    const plan = card(page, 'behaviour-plan');
    await page.click(page.button('iep.edit', plan));
    await typeIn(page, 'what-to-do-b1', 'Offer the red card');
    page.button('common.save', plan)!.focus();
    await page.click(page.button('common.save', plan));
    expectFocusWaitsOn('common.save');
    // Nothing is given up while it is on its way.
    await page.click(page.button('common.cancel', plan));
    expect(plan.querySelector('form')).not.toBeNull();
    page.http.expectOne(`${PLAN}/b1`).flush(...CONFLICT);
    await page.render();
    page.http
      .expectOne(IEP)
      .flush(withPlan([{ ...leaves, replacementBehaviour: 'Raises a hand' }], { version: 9 }));
    await page.render();
    expect(alertOf(plan)).toContain('iep.errors.conflict');
    await page.click(page.button('common.save', plan));
    expect(page.http.expectOne(`${PLAN}/b1`).request.body).toMatchObject({
      whatToDo: 'Offer the red card',
      replacementBehaviour: 'Raises a hand',
    });
  });

  it('loses an entry after a question, and asks before the page is left with something typed', async () => {
    const page = await openPlan(withPlan([leaves]));
    const plan = card(page, 'behaviour-plan');
    await page.click(page.button('iep.behaviour.add'));
    await typeIn(page, 'behaviour-new', 'Shouts');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    await page.click(page.button('common.cancel', plan));
    page.confirms.answer = true;
    await page.click(page.button('common.remove', plan));
    expect(page.asked[1]).toMatchObject({
      messageKey: 'iep.behaviour.remove.message',
      params: { name: 'Leaves his seat' },
      danger: true,
    });
    const gone = page.http.expectOne(`${PLAN}/b1`);
    expect(gone.request.method).toBe('DELETE');
    gone.flush(withPlan([], { version: 7 }));
    await page.render();
    expect(entries(plan)).toHaveLength(0);
    expectFocusOn('iep.sections.names.BehaviourPlan');
  });

  it('is read without a button by who may not change it', async () => {
    const page = await openPlan(readOnly(withPlan([leaves])));
    const plan = card(page, 'behaviour-plan');
    expect(valueOf(plan, 'iep.behaviour.whatToDo')).toBe('Offer the card');
    expect(plan.querySelector('button')).toBeNull();
  });

  it('says on its objective what to do about another measurement type, and what goes when it is removed', async () => {
    const practised: IepFamilyPractice = {
      id: 'p1',
      objective: leaves.objective!,
      instruction: { ar: null, en: 'Sit at dinner' },
      isPrefilled: false,
    };
    const iep = withSections({
      behaviourPlan: { section: shownSection, entries: [leaves] },
      familyRole: { ...noSections.familyRole, section: shownSection, practices: [practised] },
    });
    const page = await openPlan(iep);
    const [plain, linked] = page.el.querySelectorAll<HTMLElement>('app-objective-item');
    page.confirms.answer = false;
    await page.click(page.button('common.remove', plain));
    expect(page.asked[0].params).toMatchObject({ also: '' });
    await page.click(page.button('common.remove', linked));
    expect(page.asked[1].params).toMatchObject({ also: ' iep.actions.remove.also.both' });

    await page.click(page.button('iep.edit', linked));
    page.http
      .expectOne((r) => r.url === `${IEP}/objective-offer`)
      .flush({ objectives: [], otherAges: [], otherAgesCount: 0 });
    await page.render();
    await choose(page, 'type-o2', 'iep.measurementTypes.Rating');
    await page.click(page.button('common.save', linked));
    page.http
      .expectOne(`${IEP}/objectives/o2`)
      .flush(...refuse('iep.objectives.measures_behaviour'));
    await page.render();
    page.http.expectOne(IEP).flush(iep);
    await page.render();
    expect(alertOf(linked)).toContain('iep.errors.objectives.measures_behaviour');
  });
});

describe('the transition plan', () => {
  const PLAN = `${IEP}/transition-plan`;
  const visit: IepTransitionAction = {
    id: 't1',
    description: 'Visit the new school',
    responsible: sara,
    dueDate: '2026-03-10',
    isDone: false,
    doneAt: null,
    doneBy: null,
  };
  const withPlan = (actions: IepTransitionAction[] | null, extra: Partial<Iep> = {}): Iep =>
    withSections(
      {
        transitionPlan: actions
          ? { section: shownSection, type: 'NextStage', expectedDate: '2026-09-01', actions }
          : { ...noSections.transitionPlan, section: addedSection },
      },
      extra,
    );
  const plan = (p: Opened) => card(p, 'transition-plan');
  const box = (p: Opened) => plan(p).querySelector<HTMLInputElement>('input[type=checkbox]')!;
  /** Only the date: the page still waits for real time. */
  const today = (day: string) =>
    vi.useFakeTimers({ now: new Date(`${day}T09:00:00Z`), toFake: ['Date'] });

  it('is started with its type and date, and then takes actions', async () => {
    const page = await openPlan(withPlan(null));
    expect(plan(page).textContent).toContain('iep.transition.empty');
    await page.click(page.button('iep.transition.start'));
    await page.click(page.button('common.save', plan(page)));
    page.http.expectNone(PLAN);
    await choose(page, 'transition-type', 'iep.transition.types.NextStage');
    await typeIn(page, 'transition-date', '2026-09-01');
    await page.click(page.button('common.save', plan(page)));
    const put = page.http.expectOne(PLAN);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ type: 'NextStage', expectedDate: '2026-09-01' });
    put.flush(withPlan([], { version: 7 }));
    await page.render();
    expect(valueOf(plan(page), 'iep.transition.expectedDate')).toBe('01/09/2026');
    expect(plan(page).querySelector('form')).toBeNull();

    await page.click(page.button('iep.transition.addAction'));
    page.http
      .expectOne((r) => r.url === `${IEP}/services/staff`)
      .flush({ items: [sara], page: 1, pageSize: 20, totalCount: 1 });
    await page.render();
    await typeIn(page, 'action-new', 'Visit the new school');
    document.querySelector('#action-staff-new')!.dispatchEvent(new Event('focusin'));
    await page.render();
    await page.click(document.querySelector<HTMLElement>('mat-option'));
    await typeIn(page, 'due-date-new', '2026-03-10');
    await page.click(page.button('common.save', plan(page)));
    const post = page.http.expectOne(`${PLAN}/actions`);
    expect(post.request.body).toEqual({
      description: 'Visit the new school',
      responsibleId: 'u1',
      dueDate: '2026-03-10',
    });
  });

  it.each([
    ['2026-03-10', false],
    ['2026-03-11', true],
  ])('says in words on %s whether an action is overdue: %s', async (day, isOverdue) => {
    today(day);
    const page = await openPlan(withPlan([visit]));
    const name = entries(plan(page))[1].querySelector('h3')!;
    expect(name.textContent!.includes('iep.transition.overdue')).toBe(isOverdue);
  });

  it('ticks an action where it stands, and says then who did it instead of overdue', async () => {
    today('2026-04-01');
    const page = await openPlan(withPlan([visit]));
    await page.click(box(page));
    const put = page.http.expectOne(`${PLAN}/actions/t1/done`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ isDone: true });
    const done = { ...visit, isDone: true, doneAt: '2026-04-01T09:00:00Z', doneBy: mona };
    put.flush(withPlan([done], { version: 7 }));
    await page.render();
    const [, action] = entries(plan(page));
    expect(action.textContent).not.toContain('iep.transition.overdue');
    expect(valueOf(action, 'iep.transition.doneBy')).toBe('Mona · 01/04/2026');
    expect(box(page).checked).toBe(true);
  });

  it('shows an action as it is saved when the tick was refused', async () => {
    const page = await openPlan(withPlan([visit]));
    await page.click(box(page));
    page.http.expectOne(`${PLAN}/actions/t1/done`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(withPlan([visit], { version: 9 }));
    await page.render();
    expect(box(page).checked).toBe(false);
    expect(alertOf(entries(plan(page))[1])).toContain('iep.errors.conflict');
  });

  it('is removed with its actions, after a question that says so', async () => {
    const page = await openPlan(withPlan([visit]));
    await page.click(page.button('common.remove', entries(plan(page))[0]));
    // The sentence itself is checked with the real texts.
    expect(page.asked[0].messageKey).toBe('iep.transition.remove.message');
    const gone = page.http.expectOne(PLAN);
    expect(gone.request.method).toBe('DELETE');
    gone.flush(withPlan(null, { version: 7 }));
    await page.render();
    expect(page.button('iep.transition.start')).toBeDefined();
    expectFocusOn('iep.sections.names.TransitionPlan');
  });

  it('is read without a button or a box by who may not change it', async () => {
    const page = await openPlan(readOnly(withPlan([visit])));
    expect(plan(page).textContent).toContain('Visit the new school');
    expect(plan(page).querySelector('button, input')).toBeNull();
  });
});

describe('the family role', () => {
  const ROLE = `${IEP}/family-role`;
  const reads: IepFamilyPractice = {
    id: 'p1',
    objective: { id: 'o1', performance: objective.performance, status: null, isPending: false },
    instruction: { ar: 'اقرأ معه', en: 'Read with him' },
    isPrefilled: true,
  };
  const withRole = (role: Partial<IepSections['familyRole']>, extra: Partial<Iep> = {}): Iep =>
    withSections(
      { familyRole: { ...noSections.familyRole, section: shownSection, ...role } },
      extra,
    );
  const role = (p: Opened) => card(p, 'family-role');

  it('says which instructions the system filled in, and takes them in both languages', async () => {
    const page = await openPlan(withRole({ practices: [reads] }));
    const practice = role(page).querySelector<HTMLElement>('.practice')!;
    expect(practice.textContent).toContain('iep.family.prefilled');
    await page.click(page.button('iep.edit', practice));
    expect(document.querySelector<HTMLTextAreaElement>('#instruction-ar-p1')!.value).toBe(
      'اقرأ معه',
    );
    await typeIn(page, 'instruction-ar-p1', '');
    await typeIn(page, 'instruction-en-p1', ' ');
    await page.click(page.button('common.save', practice));
    page.http.expectNone(`${ROLE}/practices/p1`);
    expect(practice.textContent).toContain('iep.ownText.oneLanguage');
    await typeIn(page, 'instruction-en-p1', 'Read a story every evening');
    await page.click(page.button('common.save', practice));
    const put = page.http.expectOne(`${ROLE}/practices/p1`);
    const instruction = { ar: null, en: 'Read a story every evening' };
    expect(put.request.body).toEqual({ instruction });
    put.flush(withRole({ practices: [{ ...reads, instruction, isPrefilled: false }] }));
    await page.render();
    expect(role(page).textContent).not.toContain('iep.family.prefilled');
  });

  it('takes another objective that is worked on, each once', async () => {
    const pending = { ...quantity, id: 'o3', isPending: true, performance: { ar: null, en: 'No' } };
    const page = await openPlan({
      ...withRole({ practices: [reads] }),
      academicServices: [{ ...goal, objectives: [objective, quantity, pending] }],
    });
    await page.click(page.button('iep.family.add'));
    await page.click(document.getElementById('practice-objective'));
    expect([...document.querySelectorAll('mat-option')].map(words)).toEqual(['Stays seated']);
    await page.click(document.querySelector<HTMLElement>('mat-option'));
    await typeIn(page, 'instruction-en-new', 'Sit at dinner');
    await page.click(page.button('common.save', role(page)));
    const post = page.http.expectOne(`${ROLE}/practices`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({
      objectiveId: 'o2',
      instruction: { ar: null, en: 'Sit at dinner' },
    });
  });

  it('has no button to add one when every objective is in it', async () => {
    const page = await openPlan(
      withSections(
        { familyRole: { ...noSections.familyRole, section: shownSection, practices: [reads] } },
        {},
        [objective],
      ),
    );
    expect(page.button('iep.family.add')).toBeUndefined();
  });

  it('keeps how the school contacts the family, and empties what was cleared', async () => {
    const page = await openPlan(withRole({ contactHow: 'By phone', guidance: 'Be patient' }));
    const [contact] = entries(role(page));
    expect(valueOf(contact, 'iep.family.contactHow')).toBe('By phone');
    expect(valueOf(contact, 'iep.family.contactHowOften')).toBe('—');
    expect(page.button('common.remove', contact)).toBeUndefined();
    await page.click(page.button('iep.edit', contact));
    await typeIn(page, 'family-contactHowOften', 'Every week');
    await typeIn(page, 'family-guidance', '');
    await page.click(page.button('common.save', contact));
    const put = page.http.expectOne(ROLE);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      contactHow: 'By phone',
      contactHowOften: 'Every week',
      guidance: null,
    });
  });

  it('lets go of an objective after a question', async () => {
    const page = await openPlan(withRole({ practices: [reads] }));
    await page.click(page.button('common.remove', role(page).querySelector('.practice')!));
    expect(page.asked[0].params).toEqual({ name: 'Reads ten words' });
    expect(page.http.expectOne(`${ROLE}/practices/p1`).request.method).toBe('DELETE');
  });

  it('is read without a button by who may not change it', async () => {
    const page = await openPlan(readOnly(withRole({ practices: [reads] })));
    expect(role(page).textContent).toContain('Read with him');
    expect(role(page).querySelector('button')).toBeNull();
  });
});

describe('what the family marked done', () => {
  const mark = {
    id: 'd1',
    objectiveId: 'o1',
    objective: { ar: null, en: 'Looks at people' },
    instruction: { ar: null, en: 'Look at him' },
    by: sara,
    at: '2026-03-20T08:00:00Z',
    note: 'He did it twice',
    photoName: 'home.png',
  };
  const withMarks = (
    doneMarks: IepDoneMark[] | undefined,
    extra: Partial<Iep> = {},
    isShown = true,
  ) =>
    withSections(
      {
        familyRole: {
          ...noSections.familyRole,
          section: isShown ? shownSection : hiddenSection,
          ...(doneMarks && { doneMarks }),
        },
      },
      extra,
    );
  const role = (p: Opened) => card(p, 'family-role');
  const ask = (p: Opened) =>
    p.el.querySelector<HTMLAnchorElement>('a[href^="/conversations/activity-request"]');

  it('is a list of who did what and when, with the note and the photo', async () => {
    const page = await openPlan(withMarks([mark], active));
    const item = role(page).querySelector('app-done-marks li')!;
    for (const text of ['Looks at people', 'Look at him', 'He did it twice', 'home.png'])
      expect(words(item)).toContain(text);
    expect(words(item)).toContain('20/03/2026');

    await page.click(page.button('home.png', item));
    page.http.expectOne(`${IEP}/family-role/done-marks/d1/photo`);
  });

  it('says that it was a former guardian when their account was erased since', async () => {
    const page = await openPlan(withMarks([{ ...mark, by: null }], active));
    expect(words(role(page).querySelector('app-done-marks li')!)).toContain(
      'common.formerGuardian',
    );
  });

  it('is shown also when the family role is not on the IEP, and says when there is nothing', async () => {
    expect(role(await openPlan(withMarks([mark], active, false)))).not.toBeNull();
    TestBed.resetTestingModule();
    const page = await openPlan(withMarks([], active));
    expect(role(page).querySelector('app-done-marks')!.textContent).toContain(
      'iep.family.doneMarks.empty',
    );
  });

  it('takes no room for a reader whom the API gives no marks', async () => {
    const page = await openPlan(readOnly(withMarks(undefined, active)));
    expect(role(page).querySelector('app-done-marks')).toBeNull();
    expect(ask(page)).toBeNull();
  });

  it('has the way to ask the family on an Active IEP, for who may change it', async () => {
    const page = await openPlan(withMarks([], active));
    expect(ask(page)!.getAttribute('href')).toBe('/conversations/activity-request?studentId=s1');
    TestBed.resetTestingModule();
    expect(ask(await openPlan(withMarks([])))).toBeNull();
  });
});

describe('the consultation log', () => {
  const LOG = `${IEP}/consultations`;
  const talk: IepConsultation = {
    id: 'n1',
    heldOn: '2026-03-20',
    participants: 'Mona and the class teacher',
    topic: 'Seating',
    outcome: 'Front row',
    notes: null,
    addedBy: mona,
    addedAt: '2026-03-20T08:00:00Z',
    correctedBy: null,
    correctedAt: null,
    canEdit: true,
  };
  const withLog = (
    log: IepConsultation[],
    { canAddEntry = true, ...extra }: Partial<Iep> & { canAddEntry?: boolean } = {},
  ): Iep =>
    withSections(
      { consultation: { section: shownSection, entries: log, canAddEntry } },
      { ...active, ...extra },
    );
  const log = (p: Opened) => card(p, 'consultation');
  /** Someone on the care team, who is not a Supervisor. `own` has the ids of the entries they added. */
  const teamMember = (iep: Iep, own: string[] = []): Iep => {
    const read = readOnly(iep);
    const { consultation } = read.sections;
    return {
      ...read,
      sections: {
        ...read.sections,
        consultation: {
          ...consultation,
          entries: consultation.entries.map((e) => ({ ...e, canEdit: own.includes(e.id) })),
          canAddEntry: true,
        },
      },
    };
  };

  it('starts with the Active IEP, and says so on a Draft', async () => {
    const page = await openPlan(withLog([], { status: 'Draft', canAddEntry: false }));
    expect(log(page).textContent).toContain('iep.consultation.fromActive');
    expect(log(page).textContent).toContain('iep.consultation.notForGuardian');
    expect(page.button('iep.consultation.add')).toBeUndefined();
  });

  it('is corrected by who added an entry, on their own only, and they remove none', async () => {
    const others = { ...talk, id: 'n2', topic: 'Reading', addedBy: sara };
    const page = await openPlan(teamMember(withLog([others, talk]), ['n1']));
    const [theirs, own] = entries(log(page));
    expect(page.button('iep.edit', theirs)).toBeUndefined();
    expect(page.button('common.remove', log(page))).toBeUndefined();
    await page.click(page.button('iep.edit', own));
    await typeIn(page, 'outcome-n1', 'Second row');
    await page.click(page.button('common.save', own));
    const put = page.http.expectOne(`${LOG}/n1`);
    expect(put.request.method).toBe('PUT');
    // A refusal that leaves them the entry shows in the form, and what was typed stays.
    put.flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(teamMember(withLog([others, talk], { version: 9 }), ['n1']));
    await page.render();
    expect(alertOf(own)).toContain('iep.errors.conflict');
    expect(page.el.querySelectorAll('[role=alert]')).toHaveLength(1);
    await page.click(page.button('common.save', own));
    const again = page.http.expectOne(`${LOG}/n1`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toMatchObject({ outcome: 'Second row' });
    again.flush(teamMember(withLog([others, talk], { version: 10 }), ['n1']));
    await page.render();
    expectFocusOn('Seating');
  });

  it('says on the page why the form is gone when the entry is no longer theirs to correct', async () => {
    const page = await openPlan(teamMember(withLog([talk]), ['n1']));
    await page.click(page.button('iep.edit', log(page)));
    await typeIn(page, 'outcome-n1', 'Second row');
    await page.click(page.button('common.save', log(page)));
    page.http.expectOne(`${LOG}/n1`).flush(...refuse('iep.consultation.not_yours', 403));
    await page.render();
    page.http.expectOne(IEP).flush(teamMember(withLog([talk], { version: 9 })));
    await page.render();
    expect(log(page).querySelector('form')).toBeNull();
    expect(alertOf(page.el)).toContain('iep.errors.consultation.not_yours');
  });

  it('takes an entry of a care team member, who changes none of the others', async () => {
    const page = await openPlan(teamMember(withLog([talk])));
    expect(page.button('iep.edit', log(page))).toBeUndefined();
    expect(page.button('common.remove', log(page))).toBeUndefined();
    await page.click(page.button('iep.consultation.add'));
    await typeIn(page, 'held-on-new', '2999-01-01');
    await typeIn(page, 'topic-new', 'Breaks');
    await typeIn(page, 'participants-new', 'Mona and Sara');
    await page.click(page.button('common.save', log(page)));
    page.http.expectNone(LOG);
    expect(log(page).textContent).toContain('iep.errors.consultation.in_future');
    await typeIn(page, 'held-on-new', '2026-03-21');
    await page.click(page.button('common.save', log(page)));
    const post = page.http.expectOne(LOG);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({
      heldOn: '2026-03-21',
      participants: 'Mona and Sara',
      topic: 'Breaks',
      outcome: null,
      notes: null,
    });
    // A refusal shows in the form, although this caller may not edit the IEP.
    post.flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(teamMember(withLog([talk], { version: 9 })));
    await page.render();
    expect(alertOf(log(page))).toContain('iep.errors.conflict');
    expect(page.el.querySelectorAll('[role=alert]')).toHaveLength(1);
  });

  it('is corrected and cleared by a Supervisor, in the order of the API', async () => {
    const later = {
      ...talk,
      id: 'n2',
      topic: 'Reading',
      heldOn: '2026-03-25',
      correctedBy: sara,
      correctedAt: '2026-03-26T08:00:00Z',
    };
    const page = await openPlan(withLog([later, talk]));
    const [first, second] = entries(log(page));
    expect(first.querySelector('h3')!.textContent).toContain('Reading');
    expect(valueOf(first, 'iep.consultation.correctedBy')).toBe('Sara · 26/03/2026');
    expect(valueOf(second, 'iep.consultation.correctedBy')).toBeUndefined();
    await page.click(page.button('iep.edit', second));
    await typeIn(page, 'outcome-n1', 'Second row');
    await page.click(page.button('common.save', second));
    const put = page.http.expectOne(`${LOG}/n1`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toMatchObject({ topic: 'Seating', outcome: 'Second row' });
    put.flush(withLog([later, talk], { version: 7 }));
    await page.render();
    await page.click(page.button('common.remove', first));
    expect(page.http.expectOne(`${LOG}/n2`).request.method).toBe('DELETE');
  });
});

describe('the history of parts that come and go', () => {
  const value = (v: string) => ({ value: v, ar: null, en: null });
  const name = (en: string) => ({ value: null, ar: en, en });
  const item = (kind: HistoryItem['kind'], changes: HistoryChange[]): HistoryItem => ({
    id: kind,
    kind,
    by: sara,
    at: '2026-03-12T08:00:00Z',
    changes,
  });
  const linesOf = async (...items: HistoryItem[]) => {
    const page = await openPlan(started, items);
    return [...page.el.querySelectorAll('app-history-card ol > li')].map(words);
  };

  it('names a new service or accommodation beside its values, or alone when there are none', async () => {
    const of = name('Speech therapy');
    const [support, bare, removed] = await linesOf(
      item('SupportServiceAdded', [
        { field: 'goal', before: null, after: value('Joins in play'), of },
        { field: 'responsible', before: null, after: name('Mona'), of },
      ]),
      item('AccommodationAdded', [
        { field: 'accommodation', before: null, after: name('Longer time'), of: null },
      ]),
      item('AccommodationRemoved', [
        { field: 'note', before: value('Half more'), after: null, of: name('Longer time') },
      ]),
    );
    expect(support).toContain('iep.history.fields.goal · Speech therapyJoins in play');
    expect(support).toContain('iep.history.fields.responsible · Speech therapy: Mona');
    expect(bare).toContain('iep.history.fields.accommodation: Longer time');
    expect(removed).toContain('iep.history.fields.note · Longer timeHalf more');
    // "From nothing to it" says no more than itself.
    for (const line of [support, bare, removed]) expect(line).not.toContain('iep.history.change');
  });

  it('says the name of a service that was added once', async () => {
    const of = name('Speech therapy (Mona)');
    const [added] = await linesOf(
      item('SessionServiceAdded', [
        { field: 'service', before: null, after: name('Speech therapy'), of },
        { field: 'provider', before: null, after: name('Mona'), of },
        { field: 'sessionsPerWeek', before: null, after: value('2'), of },
      ]),
    );
    expect(added).toContain('iep.history.fields.service: Speech therapy');
    expect(added).toContain('iep.history.fields.provider: Mona');
    expect(added).toContain('iep.history.fields.sessionsPerWeek: 2');
    expect(added.match(/Speech therapy/g)).toHaveLength(1);
  });

  it('names a service that was removed, and shows what it said', async () => {
    const speech = name('Speech therapy (Mona)');
    const social = name('Social support');
    const [session, support] = await linesOf(
      item('SessionServiceRemoved', [
        { field: 'service', before: name('Speech therapy'), after: null, of: speech },
        { field: 'sessionsPerWeek', before: value('2'), after: null, of: speech },
        { field: 'totalByHand', before: value('20'), after: null, of: speech },
        { field: 'provider', before: name('Mona'), after: null, of: speech },
      ]),
      item('SupportServiceRemoved', [
        { field: 'goal', before: value('Joins in play'), after: null, of: social },
        { field: 'startDate', before: value('2026-03-04'), after: null, of: social },
      ]),
    );
    expect(session).toContain('iep.history.kinds.SessionServiceRemoved');
    const of = 'Speech therapy (Mona)';
    expect(session).toContain(`iep.history.fields.service · ${of}: Speech therapy`);
    expect(session).toContain(`iep.history.fields.sessionsPerWeek · ${of}: 2`);
    expect(session).toContain(`iep.history.fields.totalByHand · ${of}: 20`);
    expect(session).toContain(`iep.history.fields.provider · ${of}: Mona`);
    expect(support).toContain('iep.history.kinds.SupportServiceRemoved');
    expect(support).toContain('iep.history.fields.goal · Social supportJoins in play');
    expect(support).toContain('iep.history.fields.startDate · Social support: 04/03/2026');
    for (const line of [session, support]) expect(line).not.toContain('iep.history.change');
  });

  it('puts the values of a section into words, and leaves the name that somebody wrote as it is', async () => {
    const of = value('Leaves his seat');
    const [added, ticked, section] = await linesOf(
      item('BehaviourAdded', [
        { field: 'likelyReason', before: null, after: value('Avoidance'), of },
        { field: 'strategies', before: null, after: name('Modelling\nPraise'), of },
      ]),
      item('TransitionActionChanged', [
        { field: 'done', before: value('false'), after: value('true'), of: value('Visit') },
        {
          field: 'dueDate',
          before: value('2026-03-10'),
          after: value('2026-03-12'),
          of: value('Visit'),
        },
      ]),
      item('SectionAdded', [
        { field: 'section', before: null, after: value('FamilyRole'), of: null },
        { field: 'instruction', before: null, after: name('Read with him'), of: name('Reads') },
      ]),
    );
    expect(added).toContain('likelyReason · Leaves his seat: iep.behaviour.reasons.Avoidance');
    expect(added).toContain('strategies · Leaves his seat: Modelling and Praise');
    expect(ticked).toContain('iep.history.fields.done · Visit: iep.history.change');
    expect(ticked).toContain('iep.history.fields.dueDate · Visit: iep.history.change');
    expect(section).toContain('iep.history.fields.section: iep.sections.names.FamilyRole');
    expect(section).toContain('iep.history.fields.instruction · ReadsRead with him');
  });
});
