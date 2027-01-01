import { HttpRequest } from '@angular/common/http';
import { canBePressed, expectFocusOn, expectFocusWaitsOn, tryToClose } from '@shared/testing';
import { Iep, IepObjective, IepPoint, OfferedObjective } from './data-access/models';
import {
  entry,
  mona,
  objective,
  point,
  readOnly,
  sara,
  started,
  written,
} from './testing/iep-data';
import { CONFLICT, IEP, openIep, openPlan } from './testing/open-iep';
import { Opened, checkboxOf, choose, dialog, dialogGone, typeIn } from './testing/page-actions';

const OFFER = `${IEP}/objective-offer`;
const OBJECTIVE = `${IEP}/objectives/o1`;
const OWN = `${IEP}/objectives/o9`;

const waiting = (id: string, nameEn: string, waitsFor: IepPoint['waitsFor']): IepPoint => ({
  ...point,
  id,
  nameAr: `${nameEn} ar`,
  nameEn,
  waitsFor,
});
const asks = waiting('p2', 'Asks for things', 'Pick');
const waves = waiting('p3', 'Waves', 'Pick');
const nods = waiting('p4', 'Nods', 'Objective');

/** The IEP with these objectives under the subject, and these points that wait under the domain. */
const withParts = (
  objectives: IepObjective[],
  points: IepPoint[] = [],
  extra: Partial<Iep> = {},
) => ({
  ...started,
  academicServices: [{ ...started.academicServices[0], objectives }],
  skillServices: [{ ...started.skillServices[0], pointsWithoutObjective: points }],
  ...extra,
});

const offered = (
  id: string,
  en: string,
  extra: Partial<OfferedObjective> = {},
): OfferedObjective => ({
  id,
  code: id.toUpperCase(),
  performance: { ar: `${en} ar`, en },
  condition: { ar: 'في الفصل', en: 'In class' },
  criterion: { ar: 'أربع مرات', en: 'Four times' },
  domain: entry('com', 'التواصل', 'Communication'),
  subject: null,
  measurementType: 'Rating',
  target: 10,
  masteryRule: null,
  suggestedStrategy: null,
  suggestedFamilyActivity: null,
  sourceDiagnoses: [],
  ageRanges: [],
  pointIds: ['p2'],
  objectiveId: null,
  ...extra,
});
const offer = (objectives: OfferedObjective[], otherAges: OfferedObjective[] = []) => ({
  objectives,
  otherAges,
  otherAgesCount: otherAges.length,
});

const toOffer = (r: HttpRequest<unknown>) => r.url === OFFER;
const pointRow = (p: Opened, name: string) =>
  [...p.el.querySelectorAll<HTMLElement>('.uncovered li')].find((li) =>
    li.textContent!.includes(name),
  )!;
const item = (p: Opened) => p.el.querySelector<HTMLElement>('app-objective-item')!;
const buttonsOf = (root: ParentNode) =>
  [...root.querySelectorAll('button .mdc-button__label')].map((b) =>
    b.firstChild!.textContent!.trim(),
  );
const names = (root: ParentNode) =>
  [...root.querySelectorAll('.offered h3')].map((h) => h.textContent);

afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

describe('a point that waits for an objective', () => {
  it('says whether one is picked for it or it needs one, and leads from there', async () => {
    const page = await openPlan(withParts([], [asks, nods]));
    expect(pointRow(page, 'Asks for things').textContent).toContain('iep.points.waitsFor.Pick');
    expect(pointRow(page, 'Nods').textContent).toContain('iep.points.waitsFor.Objective');
    // It waits, which is no failure.
    expect(pointRow(page, 'Nods').querySelector('.tag-problem')).toBeNull();
    // The catalog links none to it, so there is no offer to open.
    expect(page.button('iep.offer.open', pointRow(page, 'Asks for things'))).toBeDefined();
    expect(page.button('iep.offer.open', pointRow(page, 'Nods'))).toBeUndefined();
    expect(page.button('iep.ownText.write', pointRow(page, 'Nods'))).toBeDefined();
  });

  it('is only read by who may not add an objective', async () => {
    const page = await openPlan(readOnly(withParts([objective], [asks, waves])));
    expect(pointRow(page, 'Asks for things').textContent).toContain('iep.points.waitsFor.Pick');
    expect(page.el.querySelectorAll('button:not(nav button), input')).toHaveLength(0);
  });

  it('can be added to by a care team member, who changes nothing else of the IEP', async () => {
    const page = await openPlan({ ...readOnly(withParts([], [asks])), canAddObjective: true });
    expect(page.button('iep.offer.open')).toBeDefined();
    expect(page.button('iep.edit')).toBeUndefined();
    expect(page.button('iep.presentLevel.add')).toBeUndefined();
  });

  it('is there again when its objective was stopped, once, and not when another has it', async () => {
    const stopped = (id: string, points: IepPoint[]): IepObjective => ({
      ...readOnly(started).academicServices[0].objectives[0],
      id,
      status: 'Stopped',
      stop: { reason: 'Too hard', by: sara, at: '2026-04-01T08:00:00Z' },
      points,
    });
    const free = { ...point, id: 'p5', nameEn: 'Writes' };
    const page = await openPlan(
      withParts([objective, stopped('o2', [point, free]), stopped('o3', [free])], [], {
        status: 'Active',
      }),
    );
    const rows = page.el.querySelectorAll('.uncovered li');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Writes');
    expect(rows[0].textContent).toContain('iep.points.objectiveStopped');
    expect(page.button('iep.offer.open', rows[0])).toBeDefined();
  });
});

describe('the offer of the catalog', () => {
  const opened = async (answer: object, iep: Iep = withParts([], [asks, waves])) => {
    const page = await openPlan(iep);
    await page.click(page.button('iep.offer.open', pointRow(page, 'Asks for things')));
    page.http.expectOne(toOffer).flush(answer);
    await page.render();
    return page;
  };

  it('is for the point, and shows of each objective its ages and its source diagnoses', async () => {
    const page = await openPlan(withParts([], [asks]));
    await page.click(page.button('iep.offer.open'));
    const request = page.http.expectOne(toOffer);
    expect(request.request.params.getAll('points')).toEqual(['p2']);
    request.flush(
      offer([
        offered('c1', 'Points', {
          ageRanges: [entry('r1', 'مبكرة', 'Early years')],
          sourceDiagnoses: [entry('d1', 'توحد', 'Autism'), entry('d2', 'داون', 'Down syndrome')],
        }),
        offered('c2', 'Says please'),
      ]),
    );
    await page.render();
    const [first, second] = dialog()!.querySelectorAll('.offered');
    expect(first.textContent).toContain('Early years');
    expect(first.textContent).toContain('Autism and Down syndrome');
    expect(second.textContent).toContain('iep.offer.allAges');
    expect(second.textContent).toContain('iep.offer.noDiagnosis');
    // All are of this age: there is nothing to switch on.
    expect(dialog()!.querySelector('mat-slide-toggle')).toBeNull();
  });

  it('puts the picked one on the IEP, with the version, and closes', async () => {
    const page = await opened(offer([offered('c1', 'Points'), offered('c2', 'Says please')]));
    await page.click(page.button('iep.offer.pick', dialog()!.querySelectorAll('.offered')[1]));
    const post = page.http.expectOne(`${IEP}/objectives`);
    expect(post.request.body).toEqual({ objectiveId: 'c2', pointIds: ['p2'] });
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    tryToClose();
    await page.render();
    expect(dialog()).not.toBeNull();
    post.flush(withParts([{ ...objective, points: [asks] }], [waves], { version: 7 }));
    await page.render();
    await dialogGone(page);
    expect(page.el.querySelectorAll('.uncovered li')).toHaveLength(1);
  });

  it('counts those of other ages at the bottom, and shows them on demand', async () => {
    const other = offered('c3', 'Greets', { ageRanges: [entry('r2', 'ابتدائي', 'Primary')] });
    const page = await opened(offer([offered('c1', 'Points')], [other]));
    expect(names(dialog()!)).toEqual(['Points']);
    const toggle = dialog()!.querySelector('mat-slide-toggle')!;
    expect(toggle.textContent).toContain('iep.offer.showOthers');
    await page.click(toggle.querySelector('button'));
    expect(names(dialog()!)).toEqual(['Points', 'Greets']);
    await page.click(page.button('iep.offer.pick', dialog()!.querySelectorAll('.offered')[1]));
    expect(page.http.expectOne(`${IEP}/objectives`).request.body.objectiveId).toBe('c3');
  });

  it('is searched by text in both languages, in the other ages too', async () => {
    const page = await opened(
      offer(
        [offered('c1', 'Points'), offered('c2', 'Says please')],
        [offered('c3', 'Greets', { performance: { ar: 'يُحيّي أصدقاءه', en: 'Greets' } })],
      ),
    );
    await typeIn(page, 'offer-search', 'PLEASE says');
    expect(names(dialog()!)).toEqual(['Says please']);
    await page.click(dialog()!.querySelector<HTMLElement>('mat-slide-toggle button'));
    await typeIn(page, 'offer-search', 'يحيي اصدقاءه');
    expect(names(dialog()!)).toEqual(['Greets']);
    expect(dialog()!.textContent).toContain('iep.offer.noMatch');
  });

  it('draws a long list in steps', async () => {
    const many = Array.from({ length: 45 }, (_, i) => offered(`c${i}`, `Objective ${i}`));
    const page = await opened(offer(many));
    expect(names(dialog()!)).toHaveLength(20);
    await page.click(page.button('iep.offer.more', dialog()!));
    await page.click(page.button('iep.offer.more', dialog()!));
    expect(names(dialog()!)).toHaveLength(45);
    expect(page.button('iep.offer.more', dialog()!)).toBeUndefined();
  });

  it('is opened for several points together, which one objective then covers', async () => {
    const page = await openPlan(withParts([], [asks, waves, nods]));
    expect(page.el.querySelector('.chosen')).toBeNull();
    for (const name of ['Asks for things', 'Waves']) {
      await page.click(pointRow(page, name).querySelector('input'));
    }
    await page.click(page.button('iep.offer.openForChosen'));
    const request = page.http.expectOne(toOffer);
    expect(request.request.params.getAll('points')).toEqual(['p2', 'p3']);
    request.flush(offer([offered('c1', 'Points', { pointIds: ['p2', 'p3'] })]));
    await page.render();
    await page.click(page.button('iep.offer.pick', dialog()!));
    const post = page.http.expectOne(`${IEP}/objectives`);
    expect(post.request.body).toEqual({ objectiveId: 'c1', pointIds: ['p2', 'p3'] });
    post.flush(withParts([{ ...objective, points: [asks, waves] }], [nods], { version: 7 }));
    await page.render();
    // What was ticked no longer waits.
    expect(page.el.querySelector('.chosen')).toBeNull();
  });

  it('gives the focus to "From the catalog" when the chosen points are cleared', async () => {
    const page = await openPlan(withParts([], [asks, waves]));
    await page.click(pointRow(page, 'Waves').querySelector('input'));
    const clear = page.button('iep.offer.clear')!;
    clear.focus();
    await page.click(clear);
    expect(clear.isConnected).toBe(false);
    expectFocusOn('iep.offer.fromCatalog');
  });

  it('adds one for no point, and asks for the points of one that is linked to some', async () => {
    const page = await openPlan(withParts([objective], [asks, waves]));
    await page.click(page.button('iep.offer.fromCatalog'));
    const request = page.http.expectOne(toOffer);
    expect(request.request.params.has('points')).toBe(false);
    request.flush(
      offer([
        offered('c1', 'Points', { pointIds: ['p2', 'p3'] }),
        offered('c2', 'Draws', { pointIds: [] }),
        offered('co1', 'Reads ten words', { pointIds: ['p2'], objectiveId: 'o1' }),
      ]),
    );
    await page.render();
    const [linked, linkedToNone, there] = dialog()!.querySelectorAll<HTMLElement>('.offered');
    // On the IEP already: a point is added to it by editing it.
    expect(there.querySelector('button')).toBeNull();
    expect(there.textContent).toContain('iep.offer.onTheIep');
    expect(canBePressed(page.button('iep.offer.pick', linkedToNone)!)).toBe(true);
    expect(page.button('iep.offer.pick', linked)!.disabled).toBe(true);
    await page.click(checkboxOf(linked, 'Waves'));
    await page.click(page.button('iep.offer.pick', linked));
    expect(page.http.expectOne(`${IEP}/objectives`).request.body).toEqual({
      objectiveId: 'c1',
      pointIds: ['p3'],
    });
  });

  it('stays with the reason and is read again when the IEP was changed meanwhile', async () => {
    const page = await opened(offer([offered('c1', 'Points')]));
    await page.click(page.button('iep.offer.pick', dialog()!));
    page.http.expectOne(`${IEP}/objectives`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(withParts([], [asks], { version: 9 }));
    await page.render();
    page.http.expectOne(toOffer).flush(offer([offered('c1', 'Points')]));
    await page.render();
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain('iep.errors.conflict');
    await page.click(page.button('iep.offer.pick', dialog()!));
    const again = page.http.expectOne(`${IEP}/objectives`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
  });

  it('goes when somebody else was faster with the point, and the page says why', async () => {
    const page = await opened(offer([offered('c1', 'Points')]));
    await page.click(page.button('iep.offer.pick', dialog()!));
    page.http
      .expectOne(`${IEP}/objectives`)
      .flush({ code: 'iep.points.has_objective' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http
      .expectOne(IEP)
      .flush(withParts([{ ...objective, points: [asks] }], [waves], { version: 9 }));
    await page.render();
    await dialogGone(page);
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.points.has_objective',
    );
  });

  it('can be tried again when it could not be loaded', async () => {
    const page = await openPlan(withParts([], [asks]));
    await page.click(page.button('iep.offer.open'));
    page.http.expectOne(toOffer).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry', dialog()!));
    page.http.expectOne(toOffer).flush(offer([offered('c1', 'Points')]));
    await page.render();
    expect(names(dialog()!)).toEqual(['Points']);
  });
});

describe('an objective in own words', () => {
  const write = async (page: Opened) => {
    await typeIn(page, 'performance-en-new', ' Reads the names of friends ');
    await typeIn(page, 'condition-ar-new', 'من الصور');
    await typeIn(page, 'criterion-en-new', 'Four of five');
  };
  const wording = {
    performance: { ar: null, en: 'Reads the names of friends' },
    condition: { ar: 'من الصور', en: null },
    criterion: { ar: null, en: 'Four of five' },
  };

  it('is written for a point, in one language at least', async () => {
    const page = await openPlan(withParts([], [nods]));
    await page.click(page.button('iep.ownText.write'));
    await page.click(page.button('iep.ownText.send', dialog()!));
    page.http.expectNone(`${IEP}/pending-objectives`);
    expect(dialog()!.textContent!.split('iep.ownText.oneLanguage')).toHaveLength(4);
    await write(page);
    await page.click(page.button('iep.ownText.send', dialog()!));
    const post = page.http.expectOne(`${IEP}/pending-objectives`);
    expect(post.request.body).toEqual({
      wording,
      pointIds: ['p4'],
      domainId: null,
      subjectId: null,
    });
    post.flush(withParts([{ ...written, points: [nods] }], [], { version: 7 }));
    await page.render();
    await dialogGone(page);
    expect(item(page).textContent).toContain('iep.ownText.states.Waiting');
  });

  it('is written for a domain, with a subject only in the Academic one', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.ownText.writeForDomain'));
    page.http
      .expectOne((r) => r.url === '/api/v1/catalog/domains/lookup')
      .flush([
        { ...entry('dc', 'التواصل', 'Communication'), code: 'COM' },
        { ...entry('da', 'الأكاديمي', 'Academic'), code: 'ACD' },
      ]);
    await page.render();
    await choose(page, 'own-domain', 'Academic');
    page.http
      .expectOne((r) => r.url === '/api/v1/education/subjects/lookup')
      .flush([entry('sm', 'رياضيات', 'Math')]);
    await write(page);
    await page.click(page.button('iep.ownText.send', dialog()!));
    page.http.expectNone(`${IEP}/pending-objectives`);
    await choose(page, 'own-subject', 'Math');
    await page.click(page.button('iep.ownText.send', dialog()!));
    expect(page.http.expectOne(`${IEP}/pending-objectives`).request.body).toEqual({
      wording,
      pointIds: [],
      domainId: 'da',
      subjectId: 'sm',
    });
  });

  it('is written from the offer, when nothing in it fits', async () => {
    const page = await openPlan(withParts([], [asks]));
    await page.click(page.button('iep.offer.open'));
    page.http.expectOne(toOffer).flush(offer([]));
    await page.render();
    await page.click(page.button('iep.ownText.write', dialog()!));
    for (let i = 0; i < 100 && !document.getElementById('performance-en-new'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      await page.render();
    }
    expect(dialog()!.textContent).toContain('Asks for things');
  });

  it('asks before the page is left with a text that is not sent', async () => {
    const page = await openPlan(withParts([], [nods]));
    await page.click(page.button('iep.ownText.write'));
    await write(page);
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    expect(page.router.url).toBe('/iep/ieps/i1');
  });

  it('is marked as waiting, with who wrote it, until a Supervisor approves it', async () => {
    const page = await openPlan(withParts([written]));
    expect(item(page).textContent).toContain('iep.ownText.states.Waiting');
    expect(item(page).textContent).toContain('Mona');
    page.confirms.answer = false;
    await page.click(page.button('iep.ownText.approve', item(page)));
    page.http.expectNone(`${OWN}/approve`);
    expect(page.asked[0].params).toEqual({ name: 'Reads the names of friends' });
    page.confirms.answer = true;
    await page.click(page.button('iep.ownText.approve', item(page)));
    const post = page.http.expectOne(`${OWN}/approve`);
    const approved: IepObjective = {
      ...written,
      isPending: false,
      ownText: { ...written.ownText!, state: 'Approved', decidedBy: sara },
      canEditWording: false,
      canDecide: false,
    };
    post.flush(withParts([approved], [], { version: 7 }));
    await page.render();
    expect(item(page).textContent).toContain('iep.ownText.states.Approved');
    expect(page.button('iep.ownText.approve')).toBeUndefined();
    expect(page.button('iep.ownText.reword')).toBeUndefined();
  });

  it('is rejected with a reason', async () => {
    const page = await openPlan(withParts([written]));
    await page.click(page.button('iep.actions.reject.open', item(page)));
    await typeIn(page, 'reason-o9', '   ');
    await page.click(page.button('iep.actions.reject.send', item(page)));
    page.http.expectNone(`${OWN}/reject`);
    expect(item(page).textContent).toContain('validation.required');
    await typeIn(page, 'reason-o9', ' Say how many ');
    await page.click(page.button('iep.actions.reject.send', item(page)));
    expect(page.http.expectOne(`${OWN}/reject`).request.body).toEqual({ reason: 'Say how many' });
  });

  const rejected: IepObjective = {
    ...written,
    ownText: {
      ...written.ownText!,
      state: 'Rejected',
      rejectReason: 'Say how many',
      decidedBy: sara,
      decidedAt: '2026-03-13T08:00:00Z',
    },
    canDecide: false,
  };

  it('shows its author why it was rejected, and is sent again also with the same wording', async () => {
    const page = await openPlan(withParts([rejected]));
    expect(item(page).textContent).toContain('iep.ownText.states.Rejected');
    expect(item(page).textContent).toContain('Say how many');
    await page.click(page.button('iep.ownText.reword', item(page)));
    await page.click(page.button('iep.ownText.sendAgain', item(page)));
    expect(page.http.expectOne(`${OWN}/wording`).request.body).toEqual({
      wording: {
        performance: written.performance,
        condition: written.condition,
        criterion: written.criterion,
      },
    });
  });

  it('is withdrawn after a question', async () => {
    const page = await openPlan(withParts([rejected]));
    await page.click(page.button('iep.ownText.withdraw', item(page)));
    expect(page.asked[0].titleKey).toBe('iep.ownText.withdrawal.title');
    const request = page.http.expectOne(OWN);
    expect(request.request.method).toBe('DELETE');
    request.flush(withParts([], [point], { version: 7 }));
    await page.render();
    expect(page.el.querySelector('app-objective-item')).toBeNull();
  });

  it('says so when another Supervisor decided first', async () => {
    const page = await openPlan(withParts([written]));
    await page.click(page.button('iep.ownText.approve', item(page)));
    page.http
      .expectOne(`${OWN}/approve`)
      .flush({ code: 'iep.objectives.not_waiting' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush(withParts([rejected], [], { version: 9 }));
    await page.render();
    expect(item(page).querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.objectives.not_waiting',
    );
    expect(page.button('iep.ownText.approve')).toBeUndefined();
  });

  it('is where a link from the home page leads', async () => {
    const page = await openIep('/iep/ieps/i1#objective-o9');
    page.http.expectOne(IEP).flush(withParts([objective, rejected]));
    await page.render();
    expect(document.activeElement!.textContent).toBe('Reads the names of friends');
  });
});

describe('editing an objective where it stands', () => {
  const edit = async (iep: Iep) => {
    const page = await openPlan(iep);
    await page.click(page.button('iep.edit', item(page)));
    return page;
  };
  const save = (page: Opened) => page.click(page.button('common.save', item(page)));
  const same = {
    measurementType: 'Rating',
    unit: null,
    direction: null,
    target: 10,
    trials: null,
    minimumAttempts: null,
    masteryRule: { sessions: 3, consecutive: true },
    strategyId: 'st1',
    priority: 1,
    pointIds: ['p1'],
  };

  it('sends all its values, with what was changed', async () => {
    const page = await edit(withParts([objective]));
    await typeIn(page, 'target-o1', '8');
    await typeIn(page, 'sessions-o1', '4');
    await choose(page, 'order-o1', 'iep.order.false');
    await typeIn(page, 'priority-o1', '');
    await save(page);
    const put = page.http.expectOne(OBJECTIVE);
    expect(put.request.body).toEqual({
      objective: {
        ...same,
        target: 8,
        masteryRule: { sessions: 4, consecutive: false },
        priority: null,
      },
    });
    put.flush(withParts([{ ...objective, target: 8 }], [], { version: 7 }));
    await page.render();
    expect(item(page).querySelector('form')).toBeNull();
    expect(item(page).textContent).toContain('8 / 10');
    expect(document.activeElement!.textContent).toBe('Reads ten words');
  });

  it('says at the form that a session already has a result in the old measure, and keeps what was typed', async () => {
    const iep = withParts([objective]);
    const page = await edit(iep);
    await choose(page, 'type-o1', 'PercentCorrect');
    await typeIn(page, 'target-o1', '80');
    await save(page);
    page.http
      .expectOne(OBJECTIVE)
      .flush({ code: 'iep.objectives.measure_in_use' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush(iep);
    await page.render();
    expect(item(page).querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.objectives.measure_in_use',
    );
    expect(page.el.querySelector<HTMLInputElement>('#target-o1')!.value).toBe('80');
  });

  it('asks for a unit and a direction of a quantity only', async () => {
    const page = await edit(withParts([objective]));
    expect(page.el.querySelector('#unitAr-o1, #trials-o1')).toBeNull();
    await choose(page, 'type-o1', 'Quantity');
    expect(page.el.querySelector('#trials-o1')).toBeNull();
    // A target of the old measure means nothing in the new one.
    expect(page.el.querySelector<HTMLInputElement>('#target-o1')!.value).toBe('');
    await typeIn(page, 'target-o1', '2.5');
    await save(page);
    page.http.expectNone(OBJECTIVE);
    await typeIn(page, 'unitAr-o1', 'دقائق');
    await typeIn(page, 'unitEn-o1', 'minutes');
    await choose(page, 'direction-o1', 'LowerIsBetter');
    await save(page);
    expect(page.http.expectOne(OBJECTIVE).request.body.objective).toEqual({
      ...same,
      measurementType: 'Quantity',
      target: 2.5,
      unit: { ar: 'دقائق', en: 'minutes' },
      direction: 'LowerIsBetter',
    });
  });

  it('asks for trials and a minimum of attempts of a percent only, and never fewer trials than that', async () => {
    const page = await edit(withParts([objective]));
    await choose(page, 'type-o1', 'PercentCorrect');
    expect(page.el.querySelector<HTMLInputElement>('#attempts-o1')!.value).toBe('5');
    await typeIn(page, 'target-o1', '80');
    await typeIn(page, 'trials-o1', '4');
    await save(page);
    page.http.expectNone(OBJECTIVE);
    expect(item(page).textContent).toContain('iep.objectives.tooFewTrials');
    await typeIn(page, 'attempts-o1', '3');
    await save(page);
    expect(page.http.expectOne(OBJECTIVE).request.body.objective).toEqual({
      ...same,
      measurementType: 'PercentCorrect',
      target: 80,
      trials: 4,
      minimumAttempts: 3,
    });
  });

  it.each([
    ['target-o1', '0', 'validation.out_of_range'],
    ['target-o1', '11', 'validation.out_of_range'],
    ['target-o1', '7.5', 'validation.integer'],
    ['sessions-o1', '', 'validation.required'],
    ['sessions-o1', '101', 'validation.out_of_range'],
    ['priority-o1', '1000', 'validation.out_of_range'],
  ])('refuses %s with "%s"', async (field, value, message) => {
    const page = await edit(withParts([objective]));
    await typeIn(page, field, value);
    await save(page);
    page.http.expectNone(OBJECTIVE);
    expect(item(page).textContent).toContain(message);
  });

  it('adds a point that the catalog links to it, and takes one away', async () => {
    const page = await edit(withParts([objective], [asks, waves]));
    page.http
      .expectOne(toOffer)
      .flush(
        offer([], [offered('co1', 'Reads ten words', { objectiveId: 'o1', pointIds: ['p2'] })]),
      );
    await page.render();
    expect([...item(page).querySelectorAll('mat-checkbox')].map((c) => c.textContent)).toEqual([
      'Reads a word',
      'Asks for things',
    ]);
    await page.click(checkboxOf(item(page), 'Asks for things'));
    await page.click(checkboxOf(item(page), 'Reads a word'));
    await save(page);
    expect(page.http.expectOne(OBJECTIVE).request.body.objective.pointIds).toEqual(['p2']);
  });

  it('lets one in own words cover every point that waits', async () => {
    const page = await edit(withParts([written], [asks, nods]));
    page.http.expectNone(toOffer);
    await page.click(checkboxOf(item(page), 'Nods'));
    await save(page);
    expect(page.http.expectOne(OWN).request.body.objective.pointIds).toEqual(['p1', 'p4']);
  });

  it('keeps what was typed after a conflict, and takes the newest of the rest', async () => {
    const page = await edit(withParts([objective]));
    await typeIn(page, 'target-o1', '8');
    await save(page);
    page.http.expectOne(OBJECTIVE).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(withParts([{ ...objective, priority: 4 }], [], { version: 9 }));
    await page.render();
    expect(item(page).querySelector('[role=alert]')!.textContent).toContain('iep.errors.conflict');
    await save(page);
    const again = page.http.expectOne(OBJECTIVE);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body.objective).toMatchObject({ target: 8, priority: 4 });
  });

  describe('with a point that was ticked, after a conflict', () => {
    const linked = offer([offered('co1', 'Reads ten words', { objectiveId: 'o1' })]);
    const failed = { status: 503, statusText: 'Unavailable' };
    const saveButton = (page: Opened) => page.button('common.save', item(page))!;

    /** Another point waits too, so that the offer is read again. */
    async function untilConflict(waitingNow: IepPoint[]) {
      const page = await edit(withParts([objective], [asks, waves]));
      page.http.expectOne(toOffer).flush(linked);
      await page.render();
      await page.click(checkboxOf(item(page), 'Asks for things'));
      await save(page);
      page.http.expectOne(OBJECTIVE).flush(...CONFLICT);
      await page.render();
      page.http.expectOne(IEP).flush(withParts([objective], waitingNow, { version: 9 }));
      await page.render();
      page.http.expectOne(toOffer).flush(null, failed);
      await page.render();
      return page;
    }

    it('is held back while the offer is not there, says why, and sends the point once it is', async () => {
      const page = await untilConflict([asks, waves]);
      expect(saveButton(page).disabled).toBe(true);
      const why = document.getElementById(saveButton(page).getAttribute('aria-describedby')!);
      expect(why!.textContent).toContain('iep.objectives.pointsUnknown');
      item(page).querySelector('form')!.dispatchEvent(new Event('submit'));
      await page.render();
      page.http.expectNone(OBJECTIVE);

      await page.click(page.button('common.retry', item(page)));
      page.http.expectOne(toOffer).flush(linked);
      await page.render();
      expect(item(page).textContent).not.toContain('iep.objectives.pointsUnknown');
      await save(page);
      expect(page.http.expectOne(OBJECTIVE).request.body.objective.pointIds).toEqual(['p1', 'p2']);
    });

    it('leaves the focus on "Save" while the offer is read again', async () => {
      const page = await edit(withParts([objective], [asks, waves]));
      page.http.expectOne(toOffer).flush(linked);
      await page.render();
      await page.click(checkboxOf(item(page), 'Asks for things'));
      saveButton(page).focus();
      await save(page);
      page.http.expectOne(OBJECTIVE).flush(...CONFLICT);
      await page.render();
      page.http
        .expectOne(IEP)
        .flush(withParts([objective], [{ ...asks }, { ...waves }], { version: 9 }));
      await page.render();
      expectFocusWaitsOn('common.save');
      await save(page);
      page.http.expectNone(OBJECTIVE);
      page.http.expectOne(toOffer).flush(linked);
      await page.render();
      expect(canBePressed(expectFocusOn('common.save'))).toBe(true);
      await save(page);
      expect(page.http.expectOne(OBJECTIVE).request.body.objective.pointIds).toEqual(['p1', 'p2']);
    });

    it('is not held back when the point has another objective by now', async () => {
      const page = await untilConflict([waves]);
      expect(canBePressed(saveButton(page))).toBe(true);
    });
  });

  it('says on the page why the form is gone, to a care team member too', async () => {
    const mine = { ...readOnly(withParts([objective])), canAddObjective: true };
    const page = await edit({
      ...mine,
      academicServices: [
        {
          ...mine.academicServices[0],
          objectives: [{ ...objective, canChangeResponsible: false }],
        },
      ],
    });
    await typeIn(page, 'target-o1', '8');
    await save(page);
    page.http
      .expectOne(OBJECTIVE)
      .flush({ code: 'iep.objectives.not_yours' }, { status: 403, statusText: 'Forbidden' });
    await page.render();
    page.http.expectOne(IEP).flush({ ...mine, version: 9 });
    await page.render();
    expect(item(page).querySelector('form')).toBeNull();
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.objectives.not_yours',
    );
  });

  it('asks before the page is left with a change that is not saved', async () => {
    const page = await edit(withParts([objective]));
    await typeIn(page, 'target-o1', '8');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });
});

describe('what else is done with an objective', () => {
  const ali = { id: 'u3', fullName: 'علي', fullNameEn: 'Ali' };
  const left = { id: 'u4', fullName: 'هند', fullNameEn: 'Hind' };
  const member = { hasAccess: true, isOutsideSpecialization: false, responsibleFor: 0 };

  it('has the buttons that the API allows, and no others', async () => {
    const page = await openPlan(
      withParts([{ ...readOnly(started).academicServices[0].objectives[0], canStop: true }]),
    );
    expect(buttonsOf(item(page))).toEqual(['iep.actions.stop.open']);
  });

  it('gives it to a care team member who works in the branch', async () => {
    const page = await openPlan({
      ...started,
      careTeam: [
        { ...member, user: mona },
        { ...member, user: ali },
        { ...member, user: left, hasAccess: false },
      ],
    });
    await page.click(page.button('iep.actions.responsible.open', item(page)));
    await page.click(document.getElementById('responsible-o1'));
    expect([...document.querySelectorAll('mat-option')].map((o) => o.textContent!.trim())).toEqual([
      'Mona',
      'Ali',
    ]);
    await page.click(document.querySelectorAll<HTMLElement>('mat-option')[1]);
    await page.click(page.button('iep.actions.responsible.send', item(page)));
    expect(page.http.expectOne(`${OBJECTIVE}/responsible`).request.body).toEqual({ userId: 'u3' });
  });

  it('corrects its baseline with a day and a reason', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.actions.baseline.open', item(page)));
    const send = () => page.click(page.button('iep.actions.baseline.send', item(page)));
    await typeIn(page, 'baseline-o1', '11');
    await send();
    expect(item(page).textContent).toContain('validation.out_of_range');
    expect(item(page).textContent).toContain('validation.required');
    await typeIn(page, 'baseline-o1', '5.5');
    await typeIn(page, 'baseline-on-o1', '2999-01-01');
    await typeIn(page, 'reason-o1', 'Counted again');
    await send();
    page.http.expectNone(`${OBJECTIVE}/baseline`);
    expect(item(page).textContent).toContain('iep.errors.objectives.baseline_in_future');
    await typeIn(page, 'baseline-on-o1', '2026-03-04');
    await send();
    expect(page.http.expectOne(`${OBJECTIVE}/baseline`).request.body).toEqual({
      baseline: 5.5,
      baselineOn: '2026-03-04',
      reason: 'Counted again',
    });
  });

  it('stops it with a reason, and then it reads as closed', async () => {
    const active = { status: 'Active' as const };
    const page = await openPlan(
      withParts(
        [{ ...objective, status: 'NotStarted', canStop: true, canRemove: false }],
        [],
        active,
      ),
    );
    await page.click(page.button('iep.actions.stop.open', item(page)));
    await typeIn(page, 'reason-o1', 'Too hard for now');
    await page.click(page.button('iep.actions.stop.send', item(page)));
    const post = page.http.expectOne(`${OBJECTIVE}/stop`);
    expect(post.request.body).toEqual({ reason: 'Too hard for now' });
    const closed: IepObjective = {
      ...readOnly(started).academicServices[0].objectives[0],
      status: 'Stopped',
      stop: { reason: 'Too hard for now', by: sara, at: '2026-04-01T08:00:00Z' },
    };
    post.flush(withParts([closed], [], { ...active, version: 7 }));
    await page.render();
    expect(item(page).textContent).toContain('iep.objectives.statuses.Stopped');
    expect(item(page).textContent).toContain('Too hard for now');
    expect(item(page).textContent).toContain('01/04/2026');
    expect(item(page).querySelectorAll('button')).toHaveLength(0);
  });

  it('asks before it is taken off a Draft', async () => {
    const page = await openPlan(started);
    page.confirms.answer = false;
    await page.click(page.button('common.remove', item(page)));
    expect(page.asked[0]).toMatchObject({ titleKey: 'iep.actions.remove.title', danger: true });
    page.http.expectNone(OBJECTIVE);
    page.confirms.answer = true;
    await page.click(page.button('common.remove', item(page)));
    expect(page.http.expectOne(OBJECTIVE).request.method).toBe('DELETE');
  });
});

describe('the present level of a domain that has none', () => {
  it('is added by whoever may edit the IEP, with one text at least', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.presentLevel.add'));
    page.http
      .expectOne((r) => r.url === '/api/v1/catalog/domains/lookup')
      .flush([
        entry('com', 'التواصل', 'Communication'),
        entry('soc', 'الاجتماعي', 'Social'),
        entry('mot', 'الحركي', 'Motor'),
      ]);
    await page.render();
    await page.click(document.getElementById('level-domain'));
    // Communication has one.
    expect([...document.querySelectorAll('mat-option')].map((o) => o.textContent!.trim())).toEqual([
      'Social',
      'Motor',
    ]);
    await page.click(document.querySelector<HTMLElement>('mat-option'));
    const form = page.el.querySelector<HTMLElement>('app-add-present-level')!;
    await page.click(page.button('common.save', form));
    page.http.expectNone(`${IEP}/present-levels`);
    expect(form.textContent).toContain('iep.presentLevel.writeOne');
    await typeIn(page, 'needsEnnew', 'Plays alone');
    await page.click(page.button('common.save', form));
    const post = page.http.expectOne(`${IEP}/present-levels`);
    expect(post.request.body).toEqual({
      domainId: 'soc',
      strengths: { ar: null, en: null },
      needs: { ar: null, en: 'Plays alone' },
    });
    const level = {
      id: 'l2',
      domain: entry('soc', 'الاجتماعي', 'Social'),
      strengths: { ar: null, en: null },
      needs: { ar: null, en: 'Plays alone' },
    };
    post.flush({ ...started, presentLevel: [...started.presentLevel, level], version: 7 });
    await page.render();
    expect(form.querySelector('form')).toBeNull();
    expect(page.el.querySelectorAll('app-present-level-editor')).toHaveLength(2);
  });
});

describe('the history of the objectives', () => {
  const text = (en: string) => ({ value: null, ar: `${en} ar`, en });
  const value = (v: string) => ({ value: v, ar: null, en: null });
  const of = text('Reads ten words');

  it('names the objective, and tells what came, went or changed', async () => {
    const page = await openPlan(started, [
      {
        id: 'h2',
        kind: 'BaselineCorrected',
        by: sara,
        at: '2026-03-12T08:00:00Z',
        changes: [
          { field: 'baseline', before: value('4'), after: value('5.5'), of },
          { field: 'baselineOn', before: null, after: value('2026-03-04'), of },
          { field: 'reason', before: null, after: value('Counted again'), of },
        ],
      },
      {
        id: 'h1',
        kind: 'ObjectiveAdded',
        by: mona,
        at: '2026-03-11T08:00:00Z',
        changes: [
          { field: 'objective', before: null, after: text('Reads ten words'), of: null },
          { field: 'points', before: null, after: text('Reads a word\nWrites'), of },
        ],
      },
    ]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map((li) =>
      li.textContent!.replace(/\s+/g, ' '),
    );
    expect(lines[0]).toContain('iep.history.fields.baseline · Reads ten words: iep.history.change');
    expect(lines[0]).toContain('iep.history.fields.reason · Reads ten words: Counted again');
    expect(lines[1]).toContain('iep.history.fields.objective: Reads ten words');
    expect(lines[1]).toMatch(
      /iep\.history\.fields\.points · Reads ten words: Reads a word and Writes/,
    );
  });
});
