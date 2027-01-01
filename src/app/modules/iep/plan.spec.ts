import { HistoryItem, Iep } from './data-access/models';
import {
  addedSection,
  draft,
  mona,
  objective,
  point,
  readOnly,
  sara,
  started,
} from './testing/iep-data';
import {
  answerTeam,
  CONFLICT,
  HISTORY,
  IEP,
  TEAM,
  openIep,
  openPlan,
  readOnlyTeam,
} from './testing/open-iep';

type Opened = Awaited<ReturnType<typeof openPlan>>;

const reader: Iep = readOnly(started);
const part = (p: Opened, selector: string) => p.el.querySelector<HTMLElement>(selector)!;
/** The value beside this label. */
const valueOf = (root: ParentNode, label: string) =>
  [...root.querySelectorAll('dt')]
    .find((dt) => dt.textContent!.trim() === label)
    ?.nextElementSibling?.textContent?.replace(/\s+/g, ' ')
    .trim();
const settingsCard = (p: Opened) => part(p, 'app-settings-card');
const familyNote = (p: Opened) =>
  [...p.el.querySelectorAll<HTMLElement>('app-note-card')].find((card) =>
    card.textContent!.includes('iep.notes.family-priorities.title'),
  )!;
const leaves = (p: Opened) => p.router.navigateByUrl('/iep/students/s1');

describe('the page of an IEP', () => {
  it('keeps its title while it loads, so that it is read once', async () => {
    const page = await openIep('/iep/ieps/i1');
    const title = page.el.querySelector('h1')!;
    expect(title.textContent).toContain('iep.title');
    page.http.expectOne(IEP).flush(started);
    await page.render();
    expect(page.el.querySelector('app-iep-plan')).not.toBeNull();
    expect(page.el.querySelectorAll('h1')).toHaveLength(1);
    expect(page.el.querySelector('h1')).toBe(title);
    expect(title.textContent).toContain('iep.title');
  });

  it('shows "activate by" on a Draft, and what the IEP was made from', async () => {
    const page = await openPlan(started);
    const facts = part(page, '.facts');
    expect(valueOf(facts, 'iep.activateBy')).toContain('24/03/2026');
    expect(valueOf(facts, 'iep.ageRange')).toBe('Early years');
    expect(valueOf(facts, 'iep.template')).toBe('Early years template');
    expect(facts.querySelector('a')!.getAttribute('href')).toBe(
      '/diagnosis/educational-diagnoses/e1',
    );
  });

  it('shows no "activate by" once it is active, and says that the template stays', async () => {
    const page = await openPlan({ ...started, status: 'Active', canSwitchTemplate: false });
    expect(valueOf(part(page, '.facts'), 'iep.activateBy')).toBeUndefined();
    expect(valueOf(part(page, '.facts'), 'iep.template')).toContain('iep.templateStays');
    const link = page.link('iep.changeRange')!;
    expect(link.getAttribute('href')).toBe('/iep/ieps/i1/set-up');
    expect(link.textContent).not.toContain('iep.changeRangeOrTemplate');
  });

  it('shows the plan to a reader also before anybody started it, with nothing to change', async () => {
    const page = await openPlan({ ...reader, setUpAt: null });
    expect(page.el.querySelector('app-iep-set-up')).toBeNull();
    expect(page.el.querySelectorAll('button:not(nav button)')).toHaveLength(0);
    expect(page.link('iep.changeRange')).toBeUndefined();
  });

  it('shows the plan to a reader who opens the address of the set-up', async () => {
    const page = await openIep('/iep/ieps/i1/set-up');
    page.http.expectOne(IEP).flush(reader);
    await page.render();
    expect(page.el.querySelector('app-iep-plan')).not.toBeNull();
    page.http.expectNone(`${IEP}/set-up`);
  });

  it('shows an objective under its subject, with where it starts, where it goes and who works on it', async () => {
    const page = await openPlan(started);
    const [academic] = page.el.querySelectorAll('app-goals-card');
    expect(academic.querySelector('h3')!.textContent).toContain('Arabic language');
    const view = academic.querySelector('app-objective-view')!;
    expect(view.querySelector('h4')!.textContent).toBe('Reads ten words');
    expect(valueOf(view, 'iep.objectives.condition')).toBe('From cards');
    expect(valueOf(view, 'iep.objectives.criterion')).toBe('Without help');
    expect(valueOf(view, 'iep.objectives.baseline')).toBe('4 / 10 · 02/03/2026');
    expect(valueOf(view, 'iep.objectives.target')).toBe('10 / 10');
    expect(valueOf(view, 'iep.objectives.responsible')).toBe('Mona');
    expect(valueOf(view, 'iep.objectives.strategy')).toBe('Modelling');
    expect(valueOf(view, 'iep.objectives.covers')).toContain('Reads a word');
  });

  it('shows a baseline and a target in the measure of the objective', async () => {
    const measured = {
      ...objective,
      measurementType: 'Quantity' as const,
      unit: { ar: 'دقائق', en: 'minutes' },
      direction: 'HigherIsBetter' as const,
      baseline: 5,
      baselineOn: null,
      target: 15,
    };
    const percent = {
      ...objective,
      id: 'o2',
      measurementType: 'PercentCorrect' as const,
      baseline: null,
      target: 80,
      responsible: null,
    };
    const [goal] = started.academicServices;
    const page = await openPlan({
      ...started,
      academicServices: [{ ...goal, subject: null, objectives: [measured, percent] }],
    });
    const [first, second] = page.el.querySelectorAll('app-objective-view');
    expect(valueOf(first, 'iep.objectives.baseline')).toBe('5 minutes');
    expect(valueOf(first, 'iep.objectives.target')).toBe(
      '15 minutes · iep.directions.HigherIsBetter',
    );
    expect(valueOf(second, 'iep.objectives.baseline')).toBe('iep.objectives.noBaseline');
    expect(valueOf(second, 'iep.objectives.target')).toBe('80%');
    expect(valueOf(second, 'iep.objectives.responsible')).toBe('iep.objectives.nobody');
    expect(part(page, 'app-goals-card h3').textContent).toContain('iep.goals.noSubject');
  });

  it('shows the points without an objective under their domain', async () => {
    const page = await openPlan(started);
    const skills = page.el.querySelectorAll('app-goals-card')[1];
    expect(skills.querySelector('h3')!.textContent).toContain('Communication');
    const uncovered = skills.querySelector('.uncovered')!;
    expect(uncovered.textContent).toContain('Asks for things');
    expect(uncovered.textContent).toContain('iep.points.strength');
    expect(uncovered.textContent).toContain('4 / 10');
  });

  it('shows the answer of a yes or no point in words', async () => {
    const [goal] = started.skillServices;
    const yesNo = { ...point, type: 'YesNo' as const, rating: null, isYes: false };
    const page = await openPlan({
      ...started,
      skillServices: [{ ...goal, pointsWithoutObjective: [yesNo] }],
    });
    expect(part(page, '.uncovered').textContent).toContain('definitions.no');
  });

  it('marks a responsible person who left the care team', async () => {
    const page = await openPlan({ ...started, careTeam: [] });
    expect(valueOf(part(page, 'app-objective-view'), 'iep.objectives.responsible')).toContain(
      'iep.objectives.leftTeam',
    );
  });

  it('says why an IEP cannot be shown', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http
      .expectOne(IEP)
      .flush({ code: 'iep.ieps.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.ieps.not_found',
    );
  });

  it('can be tried again when it could not be loaded', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry'));
    page.http.expectOne(IEP).flush(reader);
    await page.render();
    expect(page.el.querySelector('app-iep-plan')).not.toBeNull();
  });
});

describe('the care team on the page of an IEP', () => {
  const supervised = {
    ...readOnlyTeam,
    canAddAnyone: true,
    canRemove: true,
    members: [
      {
        user: mona,
        specializations: [],
        isOutsideSpecialization: false,
        addedBy: sara,
        addedAt: '2026-02-01T08:00:00Z',
      },
    ],
    requiredSpecializations: [
      {
        specialization: { id: 'x1', code: 'SPEECH', nameAr: 'نطق', nameEn: 'Speech' },
        isCovered: false,
      },
    ],
  };

  it('shows the required specializations as covered or not, and who is responsible for how much', async () => {
    const page = await openPlan(started, [], supervised);
    const card = part(page, 'app-care-team-card');
    expect(card.textContent).toContain('Speech');
    expect(card.textContent).toContain('diagnosis.careTeam.notCovered');
    expect(part(page, '.responsible li').textContent).toContain('Mona');
    expect(part(page, '.responsible .muted bdi').textContent).toBe('1');
  });

  it('marks a member who no longer works in the branch', async () => {
    const [member] = started.careTeam;
    const page = await openPlan({ ...started, careTeam: [{ ...member, hasAccess: false }] });
    expect(part(page, '.responsible').textContent).toContain('iep.careTeam.noAccess');
  });

  it('marks them on their objectives too, as after a move of the student to another branch', async () => {
    const [member] = started.careTeam;
    const page = await openPlan({ ...started, careTeam: [{ ...member, hasAccess: false }] });
    expect(valueOf(part(page, 'app-objective-view'), 'iep.objectives.responsible')).toBe(
      'Mona iep.careTeam.noAccess',
    );
  });

  it('is changed with the screens of Diagnosis, and the IEP is read again after it', async () => {
    const page = await openPlan(started, [], supervised);
    await page.click(part(page, 'app-care-team-card').querySelector('.member button'));
    page.http.expectOne(`${TEAM}/u2/remove`).flush({ ...supervised, members: [] });
    await page.render();
    page.http.expectOne(IEP).flush({ ...started, careTeam: [] });
    await page.render();
    expect(part(page, 'app-objective-view').textContent).toContain('iep.objectives.leftTeam');
  });

  it('is read again, with the reason, when somebody else changed it first', async () => {
    const page = await openPlan(started, [], supervised);
    await page.click(part(page, 'app-care-team-card').querySelector('.member button'));
    page.http
      .expectOne(`${TEAM}/u2/remove`)
      .flush({ code: 'diagnosis.care_team.not_member' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(TEAM).flush({ ...supervised, members: [] });
    page.http.expectOne(IEP).flush(started);
    await page.render();
    expect(part(page, '.team-error').textContent).toContain(
      'diagnosis.errors.care_team.not_member',
    );
    expect(part(page, 'app-care-team-card').querySelectorAll('.member')).toHaveLength(0);
  });
});

describe('editing an IEP in place', () => {
  it('saves the present level of a domain in both languages', async () => {
    const page = await openPlan(started);
    const editor = part(page, 'app-present-level-editor');
    expect(editor.textContent).toContain('Makes eye contact');
    await page.click(page.button('iep.edit', editor));
    await page.type('#needsEnl1', ' Needs two-word sentences ');
    await page.click(page.button('common.save', editor));
    const put = page.http.expectOne(`${IEP}/present-levels/l1`);
    expect(put.request.headers.get('If-Match')).toBe('"6"');
    expect(put.request.body).toEqual({
      strengths: { ar: 'يتواصل بالنظر', en: 'Makes eye contact' },
      needs: { ar: 'يحتاج إلى مفردات', en: 'Needs two-word sentences' },
    });
    const [level] = started.presentLevel;
    put.flush({
      ...started,
      version: 7,
      presentLevel: [{ ...level, needs: { ...level.needs, en: 'Needs two-word sentences' } }],
    });
    await page.render();
    expect(editor.querySelector('form')).toBeNull();
    expect(editor.textContent).toContain('Needs two-word sentences');
    // Every edit writes the history, so it is read again.
    page.http.expectOne((r) => r.url === HISTORY);
  });

  it('takes a note away when it is saved empty', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.type('#family-priorities', '  ');
    await page.click(page.button('common.save', familyNote(page)));
    const put = page.http.expectOne(`${IEP}/family-priorities`);
    expect(put.request.body).toEqual({ text: null });
    put.flush({ ...started, familyPriorities: null, version: 7 });
    await page.render();
    expect(familyNote(page).textContent).toContain('iep.notes.family-priorities.empty');
  });

  it('sends nothing for a note that was not changed, or is too long', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.click(page.button('common.save', familyNote(page)));
    expect(familyNote(page).querySelector('form')).toBeNull();
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.type('#family-priorities', 'x'.repeat(2001));
    await page.click(page.button('common.save', familyNote(page)));
    page.http.expectNone(`${IEP}/family-priorities`);
    expect(familyNote(page).textContent).toContain('validation.max_length');
  });

  it('shows the settings in words, and marks those changed by hand', async () => {
    const page = await openPlan({
      ...started,
      settings: { ...started.settings, changedByHand: ['graceDays'] },
    });
    const card = settingsCard(page);
    expect(valueOf(card, 'iep.settings.length')).toBe('6 months');
    expect(valueOf(card, 'iep.settings.noticeDays')).toBe('14 days');
    expect(valueOf(card, 'iep.settings.graceDays')).toBe('7 days iep.settingsCard.byHand');
    expect(valueOf(card, 'iep.settings.daysWithoutSession')).toBe('iep.off');
    expect(valueOf(card, 'iep.settings.guardianSees')).toBe('iep.guardianParts.Progress');
  });

  it('does not call a section hidden that is on the IEP all the same, and says why it is', async () => {
    const { behaviourPlan, consultation } = started.sections;
    const page = await openPlan({
      ...started,
      sections: {
        ...started.sections,
        behaviourPlan: { ...behaviourPlan, section: addedSection },
        consultation: {
          ...consultation,
          section: { ...addedSection, isAdded: false, hasEntry: true },
        },
      },
    });
    const card = settingsCard(page);
    const T = 'iep.settingsCard.shownAnyway';
    expect(valueOf(card, 'iep.settings.behaviourPlan')).toBe(`${T}.added`);
    expect(valueOf(card, 'iep.settings.consultation')).toBe(`${T}.written`);
    expect(valueOf(card, 'iep.settings.transitionPlan')).toBe('iep.sectionStates.Hidden');
    expect(valueOf(card, 'iep.settings.familyRole')).toBe('iep.sectionStates.Shown');
  });

  it('sends all settings together, without the marks', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', settingsCard(page)));
    await page.type('#graceDays', '10');
    await page.type('#followUpCheckDays', '');
    await page.click(page.button('common.save', settingsCard(page)));
    const put = page.http.expectOne(`${IEP}/settings`);
    expect(put.request.body).toEqual({
      settings: {
        length: 'Months',
        lengthMonths: 6,
        noticeDays: 14,
        graceDays: 10,
        behaviourPlan: 'Hidden',
        transitionPlan: 'Hidden',
        familyRole: 'Shown',
        consultation: 'Hidden',
        sessionsWithoutImprovement: 4,
        daysWithoutSession: null,
        followUpCheckDays: null,
        masteryRule: { sessions: 3, consecutive: true },
        guardianSees: ['Progress'],
      },
    });
  });

  it('sends no months with another length, whatever stood there', async () => {
    const page = await openPlan({
      ...started,
      settings: { ...started.settings, length: 'EndOfAcademicYear', lengthMonths: null },
    });
    await page.click(page.button('iep.edit', settingsCard(page)));
    expect(page.el.querySelector('#lengthMonths')).toBeNull();
    await page.type('#noticeDays', '20');
    await page.click(page.button('common.save', settingsCard(page)));
    const { settings } = page.http.expectOne(`${IEP}/settings`).request.body;
    expect(settings).toMatchObject({ length: 'EndOfAcademicYear', lengthMonths: null });
  });

  it.each([
    ['#noticeDays', '', 'validation.required'],
    ['#graceDays', '366', 'validation.out_of_range'],
    ['#lengthMonths', '0', 'validation.out_of_range'],
    ['#masterySessions', '2.5', 'validation.integer'],
  ])('refuses %s with "%s"', async (field, value, message) => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', settingsCard(page)));
    await page.type(field, value);
    await page.click(page.button('common.save', settingsCard(page)));
    page.http.expectNone(`${IEP}/settings`);
    expect(settingsCard(page).textContent).toContain(message);
  });

  it('keeps what was typed after a conflict, and does not undo what somebody else changed', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', settingsCard(page)));
    await page.type('#graceDays', '10');
    await page.click(page.button('common.save', settingsCard(page)));
    page.http.expectOne(`${IEP}/settings`).flush(...CONFLICT);
    await page.render();
    page.http
      .expectOne(IEP)
      .flush({ ...started, version: 9, settings: { ...started.settings, noticeDays: 30 } });
    await page.render();
    expect(settingsCard(page).querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.conflict',
    );
    await page.click(page.button('common.save', settingsCard(page)));
    const again = page.http.expectOne(`${IEP}/settings`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body.settings).toMatchObject({ graceDays: 10, noticeDays: 30 });
  });

  it('says why when the IEP can no longer be changed', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.type('#family-priorities', 'New');
    await page.click(page.button('common.save', familyNote(page)));
    page.http
      .expectOne(`${IEP}/family-priorities`)
      .flush({ code: 'iep.ieps.not_open' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush({ ...reader, status: 'Cancelled', version: 9 });
    await page.render();
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.ieps.not_open',
    );
    expect(page.button('iep.edit')).toBeUndefined();
  });

  it('asks before the page is left with something that is not saved', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.type('#family-priorities', 'New');
    page.confirms.answer = false;
    await leaves(page);
    expect(page.asked).toHaveLength(1);
    expect(page.router.url).toBe('/iep/ieps/i1');
    // The set-up has an address of its own, so it asks too.
    await page.click(page.link('iep.changeRangeOrTemplate'));
    expect(page.asked).toHaveLength(2);
    expect(page.router.url).toBe('/iep/ieps/i1');
  });

  it('does not ask when nothing was changed', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.click(page.button('iep.edit', settingsCard(page)));
    await leaves(page);
    expect(page.asked).toHaveLength(0);
    expect(page.router.url).toBe('/iep/students/s1');
  });
});

describe('the focus of a form on the page', () => {
  const focused = () => document.activeElement!;

  it.each([
    ['the present level', 'app-present-level-editor', 'textarea', 'Communication'],
    ['the settings', 'app-settings-card', '#length', 'iep.settingsCard.title'],
    ['a note', 'app-note-card', '#staff-note', 'iep.notes.staff-note.title'],
  ])('goes into %s, and back to its title', async (_, selector, field, title) => {
    const page = await openPlan(started);
    const card = part(page, selector);
    await page.click(page.button('iep.edit', card));
    expect(focused()).toBe(card.querySelector(field));
    await page.click(page.button('common.cancel', card));
    expect(focused().matches('h2, h3')).toBe(true);
    expect(focused().textContent!.trim()).toBe(title);
  });

  it('goes back to the title after a save too', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.edit', familyNote(page)));
    await page.type('#family-priorities', 'New');
    await page.click(page.button('common.save', familyNote(page)));
    page.http
      .expectOne(`${IEP}/family-priorities`)
      .flush({ ...started, familyPriorities: 'New', version: 7 });
    await page.render();
    expect(focused().textContent!.trim()).toBe('iep.notes.family-priorities.title');
  });

  it('goes into a new present level, and back to the button that adds one', async () => {
    const page = await openPlan(started);
    const adder = part(page, 'app-add-present-level');
    await page.click(page.button('iep.presentLevel.add', adder));
    expect(focused()).toBe(adder.querySelector('#level-domain'));
    await page.click(page.button('common.cancel', adder));
    expect(focused()).toBe(page.button('iep.presentLevel.add', adder));
  });
});

describe('the history of an IEP', () => {
  const line = (id: string, extra: Partial<HistoryItem> = {}): HistoryItem => ({
    id,
    kind: 'SettingsChanged',
    by: sara,
    at: '2026-03-12T08:00:00Z',
    changes: [],
    ...extra,
  });
  const value = (text: string) => ({ value: text, ar: null, en: null });
  const lines = (p: Opened) => [...part(p, 'app-history-card').querySelectorAll('ol > li')];

  it('says who did what and when', async () => {
    const page = await openPlan(started, [line('h1', { kind: 'Created' })]);
    expect(lines(page)[0].textContent).toContain('iep.history.kinds.Created');
    expect(lines(page)[0].textContent).toContain('Sara');
    expect(lines(page)[0].textContent).toContain('12/03/2026 11:00');
  });

  it('has each name of a line as an element of its own, which says its language', async () => {
    const hours = {
      field: 'sessionsPerWeek',
      ...{ before: value('1'), after: value('2') },
      of: { value: null, ar: 'علاج النطق (منى)', en: 'Speech therapy (منى)' },
    };
    const page = await openPlan(started, [line('h1', { changes: [hours] })]);
    const names = [
      ...lines(page)[0].querySelectorAll('div:last-child app-sentence:first-child bdi'),
    ];
    expect(names.map((name) => name.textContent)).toEqual(['Speech therapy', 'منى']);
  });

  it('has each name of a list as an element of its own', async () => {
    const subjects = {
      field: 'subjects',
      ...{ before: null, after: { value: null, ar: 'لغتي\nعلوم', en: 'لغتي\nScience' }, of: null },
    };
    const page = await openPlan(started, [
      line('h1', { kind: 'AccommodationAdded', changes: [subjects] }),
    ]);
    const names = [...lines(page)[0].querySelectorAll('div:last-child app-sentence bdi')];
    expect(names.map((name) => name.textContent)).toEqual(['لغتي', 'Science']);
  });

  it('folds the long texts away, with the domain of a present level', async () => {
    const needs = {
      field: 'needs',
      before: null,
      after: { value: null, ar: 'جمل', en: 'Sentences' },
      of: { value: null, ar: 'التواصل', en: 'Communication' },
    };
    const page = await openPlan(started, [line('h1', { changes: [needs] })]);
    const details = lines(page)[0].querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe(
      'iep.history.fields.needs · Communication',
    );
    expect(valueOf(details, 'iep.history.before')).toBe('—');
    expect(valueOf(details, 'iep.history.after')).toBe('Sentences');
  });

  it('reads older lines on demand, each once', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush(reader);
    await page.render();
    await answerTeam(page);
    const change = { field: 'graceDays', before: value('7'), after: value('10'), of: null };
    page.http
      .expectOne((r) => r.url === HISTORY && r.params.get('page') === '1')
      .flush({
        items: [line('h3'), line('h2', { changes: [change] })],
        page: 1,
        pageSize: 10,
        totalCount: 3,
      });
    await page.render();
    await page.click(page.button('iep.history.older'));
    page.http
      .expectOne((r) => r.url === HISTORY && r.params.get('page') === '2')
      .flush({ items: [line('h2'), line('h1')], page: 2, pageSize: 10, totalCount: 3 });
    await page.render();
    expect(lines(page as Opened)).toHaveLength(3);
    expect(page.button('iep.history.older')).toBeUndefined();
  });

  it('can be read again when it failed, and the rest of the page stands', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush({ ...draft, canEdit: false });
    await page.render();
    page.http
      .expectOne((r) => r.url === HISTORY)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    const card = part(page as Opened, 'app-history-card');
    await page.click(page.button('common.retry', card));
    page.http.expectOne((r) => r.url === HISTORY).flush({ items: [], totalCount: 0 });
    await page.render();
    expect(card.querySelector('app-load-failed')).toBeNull();
  });
});
