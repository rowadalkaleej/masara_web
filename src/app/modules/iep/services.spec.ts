import { TestBed } from '@angular/core/testing';
import { expectFocusOn } from '@shared/testing';
import { Iep, IepObjective } from './data-access/models';
import { IepServices, IepSessionService, ProviderChanged } from './data-access/service-models';
import {
  activated,
  completed,
  entry,
  mona,
  noServices,
  objective,
  offeredService,
  readOnly,
  sara,
  social,
  speech,
  started,
  suggested,
} from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import { Opened, choose, requestTo, typeIn } from './testing/page-actions';

const SESSION = `${IEP}/session-services/v1`;
const SUPPORT = `${IEP}/support-services/w1`;
const STAFF = `${IEP}/services/staff`;

const ali = { id: 'u3', fullName: 'علي', fullNameEn: 'Ali' };
const member = { hasAccess: true, isOutsideSpecialization: false, responsibleFor: 0 };
const team = [
  { ...member, user: mona },
  { ...member, user: ali },
];

const withServices = (services: Partial<IepServices>, extra: Partial<Iep> = {}): Iep => ({
  ...started,
  careTeam: team,
  services: { ...noServices, canRemove: extra.status !== 'Active', ...services },
  ...extra,
});
const active = { status: 'Active' as const };

const card = (p: Opened, kind: 'session' | 'support' | 'suggested') =>
  p.el.querySelector<HTMLElement>(`app-services-part .${kind}`)!;
const items = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLElement>('app-session-service-item, app-support-service-item'),
];
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const valueOf = (root: ParentNode, label: string) => {
  const dt = [...root.querySelectorAll('dt')].find((e) => e.textContent!.trim() === label);
  return dt?.nextElementSibling ? words(dt.nextElementSibling) : undefined;
};
const buttonsOf = (root: ParentNode) =>
  [...root.querySelectorAll('button .mdc-button__label')].map((b) =>
    b.firstChild!.textContent!.trim(),
  );
const alertOf = (root: ParentNode) => root.querySelector('[role=alert]')?.textContent;
/** The request for the names of the staff goes out as soon as the form is there. */
const answerStaff = async (p: Opened, people: object[], totalCount = people.length) => {
  p.http
    .expectOne((r) => r.url === STAFF)
    .flush({ items: people, page: 1, pageSize: 20, totalCount });
  await p.render();
};

afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

describe('the services on the page of an IEP', () => {
  const past: IepSessionService = {
    ...speech,
    id: 'v2',
    service: entry('ot', 'علاج وظيفي', 'Occupational therapy'),
    startDate: '2026-01-01',
    endDate: '2026-02-01',
    totalSessions: 10,
    hasEnded: true,
  };

  it('stand apart by type, with those that ended marked', async () => {
    const page = await openPlan(
      withServices({ sessionServices: [speech, past], supportServices: [social] }),
    );
    const [first, second] = items(card(page, 'session'));
    expect(first.textContent).toContain('Speech therapy');
    expect(first.textContent).not.toContain('iep.services.ended');
    expect(valueOf(first, 'iep.services.provider')).toBe('Mona');
    expect(valueOf(first, 'iep.services.sessionsPerWeek')).toBe('2');
    expect(valueOf(first, 'iep.services.sessionMinutes')).toBe('45 minutes');
    expect(valueOf(first, 'iep.services.mode')).toBe('iep.services.modes.Individual');
    expect(valueOf(first, 'iep.services.days')).toContain('iep.services.ofTheIep');
    expect(valueOf(first, 'iep.services.total')).toBe('iep.services.totalUnknown');
    expect(second.textContent).toContain('iep.services.ended');
    expect(valueOf(second, 'iep.services.days')).toContain('01/02/2026');
    expect(valueOf(second, 'iep.services.total')).toBe('10 · iep.services.calculated');
    const [support] = items(card(page, 'support'));
    expect(valueOf(support, 'iep.services.goal')).toBe('Joins in play');
    expect(valueOf(support, 'iep.services.responsible')).toBe('Sara');
  });

  it('are read without a button by who may not change them, with the warning and what was suggested', async () => {
    const page = await openPlan(
      readOnly(
        withServices({
          sessionServices: [speech, past],
          supportServices: [social],
          suggestedSupportServices: [suggested],
          responsibleWithoutService: [ali],
        }),
      ),
    );
    const part = page.el.querySelector('app-services-part')!;
    expect(items(part)).toHaveLength(4);
    expect(part.querySelector('.alert-warning')!.textContent).toContain('Ali');
    expect(part.querySelectorAll('button')).toHaveLength(0);
    expect(part.textContent).not.toContain('iep.services.addedByMistake');
  });

  it('mark a provider without access, as after a move of the student, until the service has ended', async () => {
    const careTeam = [{ ...member, user: mona, hasAccess: false }];
    const page = await openPlan(
      withServices({ sessionServices: [speech, past] }, { ...active, careTeam }),
    );
    const providers = items(card(page, 'session')).map((i) => valueOf(i, 'iep.services.provider'));
    expect(providers).toEqual(['Mona iep.careTeam.noAccess', 'Mona']);
  });

  it('say what to do with one that was added by mistake, on a Draft and on an Active IEP', async () => {
    const page = await openPlan(withServices({ sessionServices: [speech] }));
    expect(card(page, 'session').textContent).toContain('iep.services.addedByMistake.Draft');
    await page.click(page.button('iep.services.actions.end.open', card(page, 'session')));
    expect(items(card(page, 'session'))[0].textContent).toContain(
      'iep.services.addedByMistake.Draft',
    );
  });

  it('keep the end and the provider of one that has ended', async () => {
    const page = await openPlan(withServices({ sessionServices: [past] }, active));
    // An end by mistake is taken back by editing it.
    expect(buttonsOf(items(card(page, 'session'))[0])).toEqual([
      'iep.edit',
      'iep.services.actions.total.open',
    ]);
  });
});

describe('removing a service from a Draft', () => {
  const both = { sessionServices: [speech], supportServices: [social] };
  const removeIn = (p: Opened, kind: 'session' | 'support' | 'suggested') =>
    p.button('common.remove', card(p, kind));

  it.each([
    ['session', SESSION, 'Speech therapy', 'iep.services.session.title'],
    ['support', SUPPORT, 'Social support', 'iep.services.support.title'],
  ] as const)(
    'takes off a %s service after a question that names it, and leads to the title of the part',
    async (kind, url, name, title) => {
      const page = await openPlan(withServices(both));
      page.confirms.answer = false;
      await page.click(removeIn(page, kind));
      page.http.expectNone(url);
      expect(page.asked[0]).toMatchObject({
        titleKey: `iep.services.remove.${kind}.title`,
        messageKey: `iep.services.remove.${kind}.message`,
        params: { name },
        danger: true,
      });
      page.confirms.answer = true;
      await page.click(removeIn(page, kind));
      const request = page.http.expectOne(url);
      expect(request.request.method).toBe('DELETE');
      expect(request.request.headers.get('If-Match')).toBe('"6"');
      request.flush(withServices({ ...both, [`${kind}Services`]: [] }, { version: 7 }));
      await page.render();
      expect(items(card(page, kind))).toHaveLength(0);
      expect(words(document.activeElement!)).toBe(title);
    },
  );

  it('says who gives the session service, and that a total set by hand goes with it', async () => {
    const byHand = { ...speech, id: 'v2', totalSessions: 20, isTotalByHand: true };
    const page = await openPlan(withServices({ sessionServices: [speech, byHand] }));
    page.confirms.answer = false;
    for (const item of items(card(page, 'session'))) {
      await page.click(page.button('common.remove', item));
    }
    const [calculated, set] = page.asked.map((a) => a.params!);
    expect(calculated['provider']).toContain('Mona');
    expect(calculated['also']).toBe('');
    expect(set['also']).toContain('iep.services.remove.session.total');
  });

  it('is there for one that ended, and for one that came of a suggestion', async () => {
    const page = await openPlan(
      withServices({
        sessionServices: [{ ...speech, hasEnded: true }],
        supportServices: [
          { ...suggested, suggestion: { ...suggested.suggestion!, status: 'Approved' } },
        ],
      }),
    );
    expect(removeIn(page, 'session')).toBeDefined();
    expect(removeIn(page, 'support')).toBeDefined();
  });

  it('is not there for a suggestion, on an IEP that was ever Active, nor for who only reads', async () => {
    const services = { ...both, suggestedSupportServices: [suggested] };
    const draft = await openPlan(withServices(services));
    expect(removeIn(draft, 'suggested')).toBeUndefined();
    TestBed.resetTestingModule();

    const running = await openPlan(withServices(services, active));
    for (const kind of ['session', 'support', 'suggested'] as const) {
      expect(removeIn(running, kind)).toBeUndefined();
    }
    expect(running.button('iep.services.actions.end.open', card(running, 'session'))).toBeDefined();
    TestBed.resetTestingModule();

    const reader = await openPlan(readOnly(withServices(services)));
    expect(
      reader.button('common.remove', reader.el.querySelector('app-services-part')!),
    ).toBeUndefined();
  });

  it.each([
    ['session', SESSION],
    ['support', SUPPORT],
  ] as const)(
    'says why a %s service stays when the IEP became Active meanwhile, and reads the page again',
    async (kind, url) => {
      const page = await openPlan(withServices(both));
      await page.click(removeIn(page, kind));
      page.http
        .expectOne(url)
        .flush({ code: 'iep.services.remove_draft_only' }, { status: 409, statusText: 'Conflict' });
      await page.render();
      page.http.expectOne(IEP).flush(withServices(both, { ...active, version: 9 }));
      await page.render();
      const [item] = items(card(page, kind));
      expect(alertOf(item)).toContain('iep.errors.services.remove_draft_only');
      expect(removeIn(page, kind)).toBeUndefined();
      expect(page.el.querySelectorAll('[role=alert]')).toHaveLength(1);
      // Something else is done with it now.
      await page.click(page.button('iep.services.actions.end.open', item));
      expect(alertOf(item)).toBeUndefined();
    },
  );

  it('says so on the page when somebody else removed it first', async () => {
    const page = await openPlan(withServices(both));
    await page.click(removeIn(page, 'session'));
    page.http
      .expectOne(SESSION)
      .flush({ code: 'iep.services.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.render();
    page.http.expectOne(IEP).flush(withServices({ supportServices: [social] }, { version: 9 }));
    await page.render();
    expect(items(card(page, 'session'))).toHaveLength(0);
    expect(alertOf(page.el)).toContain('iep.errors.services.not_found');
  });
});

describe('editing a session service', () => {
  const edit = async (iep: Iep) => {
    const page = await openPlan(iep);
    await page.click(page.button('iep.edit', card(page, 'session')));
    return page;
  };
  const save = (p: Opened) => p.click(p.button('common.save', card(p, 'session')));

  it('sends all its values, with the dates that were emptied, and takes the focus back', async () => {
    const page = await edit(
      withServices({ sessionServices: [{ ...speech, startDate: '2026-03-01' }] }, active),
    );
    // Which service it is stays on an Active IEP.
    expect(document.getElementById('service-v1')).toBeNull();
    expect(document.activeElement!.id).toBe('per-week-v1');
    await typeIn(page, 'per-week-v1', '3');
    await typeIn(page, 'startDate-v1', '');
    await typeIn(page, 'endDate-v1', '2026-06-01');
    await choose(page, 'mode-v1', 'iep.services.modes.Group');
    await save(page);
    const put = page.http.expectOne(SESSION);
    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.get('If-Match')).toBe('"6"');
    expect(put.request.body).toEqual({
      serviceId: 'sp',
      sessionsPerWeek: 3,
      sessionMinutes: 45,
      mode: 'Group',
      startDate: null,
      endDate: '2026-06-01',
    });
    put.flush(
      withServices(
        { sessionServices: [{ ...speech, sessionsPerWeek: 3 }] },
        { ...active, version: 7 },
      ),
    );
    await page.render();
    expect(card(page, 'session').querySelector('form')).toBeNull();
    expectFocusOn('Speech therapy');
  });

  it('corrects on a Draft which service it is, and keeps to how the catalog gives it', async () => {
    const page = await edit(withServices({ sessionServices: [speech] }));
    page.http.expectOne(`${IEP}/services/offer`).flush({
      services: [offeredService('sp', 'Speech therapy')],
      otherAges: [offeredService('gr', 'Resource room', { mode: 'Group' })],
      otherAgesCount: 1,
    });
    await page.render();
    await choose(page, 'service-v1', 'Resource room');
    await save(page);
    expect(page.http.expectOne(SESSION).request.body).toMatchObject({
      serviceId: 'gr',
      mode: 'Group',
      sessionsPerWeek: 2,
    });
  });

  it.each([
    ['per-week-v1', '51', 'validation.out_of_range'],
    ['per-week-v1', '', 'validation.required'],
    ['minutes-v1', '4', 'validation.out_of_range'],
    ['endDate-v1', '2026-02-28', 'iep.services.endsBeforeStart'],
  ])('refuses %s with "%s"', async (field, value, message) => {
    const page = await edit(
      withServices({ sessionServices: [{ ...speech, startDate: '2026-03-01' }] }, active),
    );
    await typeIn(page, field, value);
    await save(page);
    page.http.expectNone(SESSION);
    expect(card(page, 'session').textContent).toContain(message);
  });

  it('keeps what was typed after a conflict, and takes the newest of the rest', async () => {
    const page = await edit(withServices({ sessionServices: [speech] }, active));
    await typeIn(page, 'per-week-v1', '3');
    await save(page);
    page.http.expectOne(SESSION).flush(...CONFLICT);
    await page.render();
    page.http
      .expectOne(IEP)
      .flush(
        withServices(
          { sessionServices: [{ ...speech, sessionMinutes: 30 }] },
          { ...active, version: 9 },
        ),
      );
    await page.render();
    expect(alertOf(card(page, 'session'))).toContain('iep.errors.conflict');
    await save(page);
    const again = page.http.expectOne(SESSION);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toMatchObject({ sessionsPerWeek: 3, sessionMinutes: 30 });
  });

  it('asks before the page is left with a change that is not saved', async () => {
    const page = await edit(withServices({ sessionServices: [speech] }, active));
    await typeIn(page, 'per-week-v1', '3');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });
});

describe('the total and the end of a session service', () => {
  const known = { ...speech, startDate: '2026-03-01', endDate: '2026-05-24', totalSessions: 26 };

  it('sets the total by hand', async () => {
    const page = await openPlan(withServices({ sessionServices: [known] }));
    await page.click(page.button('iep.services.actions.total.open'));
    // It is worked out already, so there is nothing to go back to.
    expect(page.button('iep.services.actions.total.calculate')).toBeUndefined();
    await typeIn(page, 'total-v1', '0');
    await page.click(page.button('iep.services.actions.total.send'));
    page.http.expectNone(`${SESSION}/total`);
    await typeIn(page, 'total-v1', '20');
    await page.click(page.button('iep.services.actions.total.send'));
    const put = page.http.expectOne(`${SESSION}/total`);
    expect(put.request.body).toEqual({ totalSessions: 20 });
    put.flush(
      withServices({ sessionServices: [{ ...known, totalSessions: 20, isTotalByHand: true }] }),
    );
    await page.render();
    expect(valueOf(card(page, 'session'), 'iep.services.total')).toBe('20 · iep.services.byHand');
  });

  it('goes back to the one that is worked out', async () => {
    const page = await openPlan(
      withServices({ sessionServices: [{ ...known, totalSessions: 20, isTotalByHand: true }] }),
    );
    await page.click(page.button('iep.services.actions.total.open'));
    await page.click(page.button('iep.services.actions.total.calculate'));
    expect(page.http.expectOne(`${SESSION}/total`).request.body).toEqual({ totalSessions: null });
  });

  it('ends it with a last day, which is not before its start', async () => {
    const page = await openPlan(withServices({ sessionServices: [known] }, active));
    await page.click(page.button('iep.services.actions.end.open'));
    const send = () => page.click(page.button('iep.services.actions.end.send'));
    await send();
    expect(card(page, 'session').textContent).toContain('validation.required');
    await typeIn(page, 'last-day-v1', '2026-02-01');
    await send();
    expect(card(page, 'session').textContent).toContain('iep.services.endsBeforeStart');
    page.http.expectNone(`${SESSION}/end`);
    await typeIn(page, 'last-day-v1', '2026-04-01');
    await send();
    const post = page.http.expectOne(`${SESSION}/end`);
    expect(post.request.body).toEqual({ endDate: '2026-04-01' });
    post.flush(
      withServices({ sessionServices: [{ ...known, endDate: '2026-04-01', hasEnded: true }] }),
    );
    await page.render();
    expect(card(page, 'session').textContent).toContain('iep.services.ended');
  });
});

describe('another provider', () => {
  const second: IepObjective = {
    ...objective,
    id: 'o2',
    performance: { ar: null, en: 'Writes a word' },
  };
  const goal = started.academicServices[0];
  const given = (service: IepSessionService, objectives: IepObjective[], version: number): Iep =>
    withServices(
      { sessionServices: [service] },
      { version, academicServices: [{ ...goal, objectives }] },
    );
  const toAli = { ...speech, provider: ali };

  /** Mona's service is given to Ali, and she still has two objectives. */
  const changed = async (left: IepObjective[] = [objective, second]) => {
    const page = await openPlan(given(speech, [objective, second], 6));
    await page.click(page.button('iep.services.actions.provider.open'));
    await choose(page, 'provider-v1', 'Ali');
    await page.click(page.button('iep.services.actions.provider.send'));
    const put = page.http.expectOne(`${SESSION}/provider`);
    expect(put.request.body).toEqual({ providerId: 'u3', takenOver: [] });
    const answer: ProviderChanged = {
      iep: given(toAli, [objective, second], 7),
      previousProvider: mona,
      objectivesOfPrevious: left.map(({ id, performance }) => ({ id, performance })),
    };
    put.flush(answer);
    await page.render();
    return page;
  };
  const question = (p: Opened) => p.el.querySelector<HTMLElement>('app-take-over-form');

  it('is chosen from the others on the care team', async () => {
    const page = await openPlan(withServices({ sessionServices: [speech] }));
    await page.click(page.button('iep.services.actions.provider.open'));
    await page.click(document.getElementById('provider-v1'));
    expect([...document.querySelectorAll('mat-option')].map(words)).toEqual(['Ali']);
  });

  it('is saved at once, and then the page asks who takes over the objectives', async () => {
    const page = await changed();
    expect(valueOf(card(page, 'session'), 'iep.services.provider')).toBe('Ali');
    expect(question(page)!.textContent).toContain('Reads ten words');
    expect(question(page)!.textContent).toContain('Writes a word');
    expect(document.activeElement!.id).toBe('take-over-o1');
    await choose(page, 'take-over-o2', 'Ali');
    await page.click(page.button('iep.services.takeOver.send'));
    const put = page.http.expectOne(`${SESSION}/provider`);
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body).toEqual({
      providerId: 'u3',
      takenOver: [{ objectiveId: 'o2', responsibleId: 'u3' }],
    });
    put.flush({
      iep: given(toAli, [objective, { ...second, responsible: ali }], 8),
      previousProvider: null,
      objectivesOfPrevious: [],
    });
    await page.render();
    expect(question(page)).toBeNull();
  });

  it('gets all of them with one button', async () => {
    const page = await changed();
    await page.click(page.button('iep.services.takeOver.all'));
    await page.click(page.button('iep.services.takeOver.send'));
    expect(page.http.expectOne(`${SESSION}/provider`).request.body.takenOver).toEqual([
      { objectiveId: 'o1', responsibleId: 'u3' },
      { objectiveId: 'o2', responsibleId: 'u3' },
    ]);
  });

  it('leaves the question unanswered when somebody says so', async () => {
    const page = await changed();
    await page.click(page.button('iep.services.takeOver.later'));
    page.http.expectNone(`${SESSION}/provider`);
    expect(question(page)).toBeNull();
    expect(page.button('iep.services.actions.provider.open')).toBeDefined();
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(0);
  });

  it('asks nothing when the previous one has no objectives', async () => {
    const page = await changed([]);
    expect(question(page)).toBeNull();
    expectFocusOn('Speech therapy');
  });

  it('asks only for what is still left when somebody else was faster', async () => {
    const page = await changed();
    await page.click(page.button('iep.services.takeOver.all'));
    await page.click(page.button('iep.services.takeOver.send'));
    page.http.expectOne(`${SESSION}/provider`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(given(toAli, [objective, { ...second, responsible: sara }], 9));
    await page.render();
    expect(alertOf(question(page)!)).toContain('iep.errors.conflict');
    await page.click(page.button('iep.services.takeOver.send'));
    expect(page.http.expectOne(`${SESSION}/provider`).request.body.takenOver).toEqual([
      { objectiveId: 'o1', responsibleId: 'u3' },
    ]);
  });

  it('says on the page why the form is gone when the service ended meanwhile', async () => {
    const page = await openPlan(withServices({ sessionServices: [speech] }));
    await page.click(page.button('iep.services.actions.provider.open'));
    await choose(page, 'provider-v1', 'Ali');
    await page.click(page.button('iep.services.actions.provider.send'));
    page.http
      .expectOne(`${SESSION}/provider`)
      .flush({ code: 'iep.services.ended' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http
      .expectOne(IEP)
      .flush(withServices({ sessionServices: [{ ...speech, hasEnded: true }] }, { version: 9 }));
    await page.render();
    expect(card(page, 'session').querySelector('form')).toBeNull();
    expect(alertOf(page.el)).toContain('iep.errors.services.ended');
  });
});

describe('a support service on the IEP', () => {
  it('searches the staff again when that failed, and puts the focus back in the field', async () => {
    const page = await openPlan(withServices({ supportServices: [social] }, active));
    await page.click(page.button('iep.edit', card(page, 'support')));
    page.http
      .expectOne((r) => r.url === STAFF)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry', card(page, 'support')));
    expect(document.activeElement).toBe(document.querySelector('#staff-w1'));
    await answerStaff(page, [sara, ali]);
    expect(page.button('common.retry', card(page, 'support'))).toBeUndefined();
  });

  it('is edited, with another responsible person from the staff of the branch', async () => {
    const page = await openPlan(withServices({ supportServices: [social] }, active));
    await page.click(page.button('iep.edit', card(page, 'support')));
    await answerStaff(page, [sara, ali]);
    const input = document.querySelector<HTMLInputElement>('#staff-w1')!;
    expect(input.value).toBe('Sara');
    await typeIn(page, 'staff-w1', 'al');
    // What is only typed chooses nobody.
    await page.click(page.button('common.save', card(page, 'support')));
    page.http.expectNone(SUPPORT);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const search = await requestTo(page, (r) => r.url === STAFF);
    expect(search.request.params.get('search')).toBe('al');
    search.flush({ items: [ali], page: 1, pageSize: 20, totalCount: 1 });
    await page.render();
    input.dispatchEvent(new Event('focusin'));
    await page.render();
    await page.click(
      [...document.querySelectorAll<HTMLElement>('mat-option')].find((o) => words(o) === 'Ali'),
    );
    await typeIn(page, 'centre-w1', ' Hope Centre ');
    await page.click(page.button('common.save', card(page, 'support')));
    expect(page.http.expectOne(SUPPORT).request.body).toEqual({
      serviceId: 'so',
      goal: 'Joins in play',
      activities: 'A meeting every week',
      startDate: null,
      endDate: null,
      responsibleId: 'u3',
      outsideCentre: 'Hope Centre',
    });
  });

  it('is ended with its last day', async () => {
    const page = await openPlan(withServices({ supportServices: [social] }));
    await page.click(page.button('iep.services.actions.end.open', card(page, 'support')));
    await typeIn(page, 'last-day-w1', '2026-04-01');
    await page.click(page.button('iep.services.actions.end.send'));
    expect(page.http.expectOne(`${SUPPORT}/end`).request.body).toEqual({ endDate: '2026-04-01' });
  });
});

describe('a suggested support service', () => {
  const rejected = {
    ...suggested,
    suggestion: {
      ...suggested.suggestion!,
      status: 'Rejected' as const,
      decidedBy: sara,
      decidedAt: '2026-03-13T08:00:00Z',
      reason: 'The school has this already',
    },
  };

  it('stands apart from the IEP, with who suggested it', async () => {
    const page = await openPlan(withServices({ suggestedSupportServices: [suggested, rejected] }));
    expect(items(card(page, 'support'))).toHaveLength(0);
    const [waiting, no] = items(card(page, 'suggested'));
    expect(waiting.textContent).toContain('iep.services.suggestions.states.Waiting');
    expect(valueOf(waiting, 'iep.services.suggestions.by')).toBe('Mona · 12/03/2026');
    expect(no.textContent).toContain('The school has this already');
    expect(buttonsOf(waiting)).toEqual([
      'iep.services.suggestions.approve',
      'iep.services.actions.reject.open',
    ]);
    expect(buttonsOf(no)).toEqual([]);
  });

  it('becomes part of the IEP when a Supervisor approves it, after a question', async () => {
    const page = await openPlan(withServices({ suggestedSupportServices: [suggested] }));
    page.confirms.answer = false;
    await page.click(page.button('iep.services.suggestions.approve'));
    page.http.expectNone(`${IEP}/suggestions/z1/approve`);
    page.confirms.answer = true;
    await page.click(page.button('iep.services.suggestions.approve'));
    const post = page.http.expectOne(`${IEP}/suggestions/z1/approve`);
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    const approved = {
      ...suggested,
      suggestion: { ...suggested.suggestion!, status: 'Approved' as const, decidedBy: sara },
    };
    post.flush(withServices({ supportServices: [approved] }, { version: 7 }));
    await page.render();
    expect(items(card(page, 'support'))).toHaveLength(1);
    expect(card(page, 'suggested')).toBeNull();
  });

  it.each(['Draft', 'Active'] as const)(
    'says before the approval what can be done with it later: %s',
    async (status) => {
      const page = await openPlan(
        withServices({ suggestedSupportServices: [suggested] }, { status }),
      );
      page.confirms.answer = false;
      await page.click(page.button('iep.services.suggestions.approve'));
      expect(page.asked[0].messageKey).toBe(`iep.services.suggestions.approval.message.${status}`);
    },
  );

  it.each([
    ['', null],
    [' Too much for now ', 'Too much for now'],
  ])('is rejected with the reason "%s", which can be left out', async (typed, reason) => {
    const page = await openPlan(withServices({ suggestedSupportServices: [suggested] }));
    await page.click(page.button('iep.services.actions.reject.open'));
    if (typed) await typeIn(page, 'reason-w9', typed);
    await page.click(page.button('iep.services.actions.reject.send'));
    expect(page.http.expectOne(`${IEP}/suggestions/z1/reject`).request.body).toEqual({ reason });
  });

  it('says so when another Supervisor decided first', async () => {
    const page = await openPlan(withServices({ suggestedSupportServices: [suggested] }));
    await page.click(page.button('iep.services.suggestions.approve'));
    page.http
      .expectOne(`${IEP}/suggestions/z1/approve`)
      .flush({ code: 'iep.suggestions.decided' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http
      .expectOne(IEP)
      .flush(withServices({ suggestedSupportServices: [rejected] }, { version: 9 }));
    await page.render();
    expect(alertOf(items(card(page, 'suggested'))[0])).toContain('iep.errors.suggestions.decided');
    expect(page.button('iep.services.suggestions.approve')).toBeUndefined();
  });
});

describe('the medical texts', () => {
  const withMedical = (iep: Iep): Iep => ({
    ...iep,
    guardianView: { ...iep.guardianView!, parts: ['MedicalInformation'] },
  });
  const cancelledIep = (isCancelledShown: boolean): Iep => {
    const iep = withMedical(completed);
    return {
      ...iep,
      status: 'Cancelled',
      guardianView: { ...iep.guardianView!, isCancelledShown },
    };
  };
  const noteWith = (p: Opened, title: string) =>
    [...p.el.querySelectorAll<HTMLElement>('app-note-card')].find((c) =>
      c.textContent!.includes(title),
    );

  it('do not even name the medications to who does not get them', async () => {
    const page = await openPlan(
      readOnly(withServices({ medicalSupport: { staffNote: 'Has an inhaler' } })),
    );
    expect(noteWith(page, 'iep.notes.staff-note.title')!.textContent).toContain('Has an inhaler');
    expect(page.el.textContent).not.toContain('iep.notes.medications');
  });

  it.each([
    ['not on a Draft', started, false],
    ['not while medical information is hidden', activated, false],
    ['once medical information is shown', withMedical(activated), true],
    ['also after the end', withMedical(completed), true],
    ['not of a Cancelled IEP that is hidden', cancelledIep(false), false],
    ['of a Cancelled IEP that is shown', cancelledIep(true), true],
  ])('say whether the guardian reads the medications: %s', async (_, iep, isRead) => {
    const page = await openPlan(iep);
    const note = noteWith(page, 'iep.notes.medications.title')!;
    expect(words(note.querySelector('.about')!)).toBe(
      `iep.notes.medications.${isRead ? 'aboutWithGuardian' : 'about'}`,
    );
  });

  it.each([
    ['who writes it', activated, false, 'aboutForWriter'],
    ['who writes it', activated, true, 'aboutForWriterWithGuardian'],
    ['who only reads it', readOnly(activated), false, 'about'],
    ['who only reads it', readOnly(activated), true, 'aboutWithGuardian'],
  ])('say to %s whether the guardian reads the note for staff', async (_, iep, isRead, key) => {
    const page = await openPlan(isRead ? withMedical(iep) : iep);
    const note = noteWith(page, 'iep.notes.staff-note.title')!;
    expect(words(note.querySelector('.about')!)).toBe(`iep.notes.staff-note.${key}`);
  });

  it('say that the medications are empty to who does get them', async () => {
    const page = await openPlan(
      readOnly(withServices({ medicalSupport: { staffNote: null, medications: { text: null } } })),
    );
    expect(noteWith(page, 'iep.notes.medications.title')!.textContent).toContain(
      'iep.notes.medications.empty',
    );
    expect(noteWith(page, 'iep.notes.staff-note.title')!.textContent).toContain(
      'iep.notes.staff-note.empty',
    );
  });

  it.each([
    ['staff-note', 'Has an inhaler'],
    ['medications', 'Ventolin, 2 puffs'],
  ])('are written by a Supervisor, each by itself: %s', async (kind, text) => {
    const page = await openPlan(withServices({}));
    await page.click(page.button('iep.edit', noteWith(page, `iep.notes.${kind}.title`)));
    await typeIn(page, kind, ` ${text} `);
    await page.click(page.button('common.save', noteWith(page, `iep.notes.${kind}.title`)));
    const put = page.http.expectOne(`${IEP}/medical-support/${kind}`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ text });
  });
});

describe('the history of the services', () => {
  const value = (v: string) => ({ value: v, ar: null, en: null });
  const of = { value: null, ar: 'علاج النطق', en: 'Speech therapy (Mona)' };

  it('names the service, and tells an empty day and a total in words', async () => {
    const page = await openPlan(started, [
      {
        id: 'h1',
        kind: 'SessionServiceChanged',
        by: sara,
        at: '2026-03-12T08:00:00Z',
        changes: [
          { field: 'sessionsPerWeek', before: null, after: value('2'), of },
          { field: 'startDate', before: null, after: value('2026-03-04'), of },
        ],
      },
    ]);
    const line = words(page.el.querySelector('app-history-card ol > li')!);
    expect(line).toContain('iep.history.kinds.SessionServiceChanged');
    expect(line).toContain('iep.history.fields.sessionsPerWeek · Speech therapy (Mona): 2');
    expect(line).toContain('iep.history.fields.startDate · Speech therapy (Mona): iep.history');
  });
});
