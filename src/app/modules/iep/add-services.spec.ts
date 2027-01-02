import { canBePressed, expectFocusOn, whyNot } from '@shared/testing';
import { Iep } from './data-access/models';
import { IepServices, OfferedService } from './data-access/service-models';
import {
  entry,
  mona,
  noServices,
  offeredService,
  readOnly,
  sara,
  social,
  speech,
  started,
} from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import {
  Opened,
  checkboxOf,
  choose,
  dialog,
  dialogGone,
  requestTo,
  typeIn,
} from './testing/page-actions';

const OFFER = `${IEP}/services/offer`;

const ali = { id: 'u3', fullName: 'علي', fullNameEn: 'Ali' };
const member = { hasAccess: true, isOutsideSpecialization: false, responsibleFor: 1 };
const withServices = (services: Partial<IepServices> = {}, version = 6): Iep => ({
  ...started,
  careTeam: [
    { ...member, user: mona },
    { ...member, user: ali },
  ],
  services: { ...noServices, ...services },
  version,
});
/** Someone on the care team, who is not a Supervisor. */
const teamMember = (iep: Iep): Iep => {
  const read = readOnly(iep);
  return { ...read, services: { ...read.services, canSuggest: true } };
};

const speechTherapy = offeredService('sp', 'Speech therapy', { isLinked: true });
const room = offeredService('rr', 'Resource room', {
  mode: 'Group',
  sessionMinutes: 30,
  sessionsPerWeek: 5,
});
const help = offeredService('so', 'Social support', {
  sessionMinutes: null,
  sessionsPerWeek: null,
});
const older = offeredService('vo', 'Vocational training', {
  ageRanges: [entry('r2', 'ابتدائي', 'Primary')],
});

const rows = () => [...dialog()!.querySelectorAll<HTMLElement>('.offered')];
const names = () => rows().map((r) => r.querySelector('mat-checkbox')!.textContent!.trim());
const fillButton = (p: Opened) => p.button('iep.services.offer.fillIn', dialog()!)!;

async function answerOffer(
  p: Opened,
  services: OfferedService[],
  otherAges: OfferedService[] = [],
) {
  p.http.expectOne(OFFER).flush({ services, otherAges, otherAgesCount: otherAges.length });
  await p.render();
}
async function opened(
  iep: Iep = withServices(),
  services = [speechTherapy, room, help],
  otherAges = [older],
) {
  const page = await openPlan(iep);
  await page.click(
    page.button(iep.canEdit ? 'iep.services.add.open' : 'iep.services.suggest.open'),
  );
  await answerOffer(page, services, otherAges);
  return page;
}
async function tick(p: Opened, name: string, type?: 'session' | 'support') {
  await p.click(checkboxOf(dialog()!, name));
  if (!type) return;
  const row = rows().find((r) => r.textContent!.includes(name))!;
  await p.click(row.querySelector<HTMLElement>(`input[type=radio][value=${type}]`));
}
async function chooseStaff(p: Opened, person: object) {
  p.http
    .expectOne((r) => r.url === `${IEP}/services/staff`)
    .flush({ items: [person], page: 1, pageSize: 20, totalCount: 1 });
  await p.render();
  document.querySelector('#staff-new')!.dispatchEvent(new Event('focusin'));
  await p.render();
  await p.click(document.querySelector<HTMLElement>('mat-option'));
}

afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

describe('adding services from the offer', () => {
  it('lists them as the API orders them, with the linked ones marked and nothing ticked', async () => {
    const page = await opened();
    expect(names()).toEqual(['Speech therapy', 'Resource room', 'Social support']);
    expect(rows()[0].textContent).toContain('iep.services.offer.linked');
    expect(rows()[1].textContent).not.toContain('iep.services.offer.linked');
    expect(rows()[0].textContent).toContain('45 minutes');
    expect(rows()[2].textContent).toContain('iep.services.offer.withoutSessions');
    expect(dialog()!.textContent).toContain('iep.services.offer.narrowed');
    expect(dialog()!.querySelectorAll('input[type=checkbox]:checked')).toHaveLength(0);
    expect(whyNot(fillButton(page))).toBe('common.nothingChosen');
  });

  it('shows those of other ages on demand, and searches in both languages', async () => {
    const page = await opened();
    await page.click(dialog()!.querySelector<HTMLElement>('mat-slide-toggle button'));
    expect(names()).toContain('Vocational training');
    await typeIn(page, 'offer-search', 'therapy AR');
    expect(names()).toEqual(['Speech therapy']);
    await typeIn(page, 'offer-search', 'nothing');
    expect(dialog()!.textContent).toContain('iep.services.offer.noMatch');
  });

  it('asks for each ticked one of which type it is before it goes on', async () => {
    const page = await opened();
    await tick(page, 'Speech therapy');
    expect(whyNot(fillButton(page))).toContain('iep.services.offer.chooseType');
    expect(dialog()!.textContent).toContain('iep.services.offer.chooseType');
    await tick(page, 'Resource room', 'support');
    expect(whyNot(fillButton(page))).toContain('iep.services.offer.chooseType');
    // Off again: it no longer holds the rest back.
    await tick(page, 'Speech therapy');
    expect(canBePressed(fillButton(page))).toBe(true);
  });

  it('fills in several one after the other, each from the defaults of the catalog', async () => {
    const page = await opened();
    await tick(page, 'Speech therapy', 'session');
    await tick(page, 'Resource room', 'session');
    await page.click(fillButton(page));
    expectFocusOn('Speech therapy');
    // The catalog allows both, so somebody has to say which.
    await page.click(page.button('iep.services.add.send', dialog()!));
    page.http.expectNone(`${IEP}/session-services`);
    expect(dialog()!.textContent!.split('validation.required')).toHaveLength(3);
    await choose(page, 'provider-new', 'Mona');
    await choose(page, 'mode-new', 'iep.services.modes.Individual');
    await page.click(page.button('iep.services.add.send', dialog()!));
    const first = page.http.expectOne(`${IEP}/session-services`);
    expect(first.request.headers.get('If-Match')).toBe('"6"');
    expect(first.request.body).toEqual({
      serviceId: 'sp',
      providerId: 'u2',
      sessionsPerWeek: 2,
      sessionMinutes: 45,
      mode: 'Individual',
      startDate: null,
      endDate: null,
    });
    first.flush(withServices({ sessionServices: [speech] }, 7));
    await page.render();

    expectFocusOn('Resource room');
    await choose(page, 'provider-new', 'Ali');
    await typeIn(page, 'per-week-new', '4');
    await page.click(page.button('iep.services.add.send', dialog()!));
    const second = page.http.expectOne(`${IEP}/session-services`);
    expect(second.request.headers.get('If-Match')).toBe('"7"');
    expect(second.request.body).toMatchObject({
      serviceId: 'rr',
      providerId: 'u3',
      sessionsPerWeek: 4,
      sessionMinutes: 30,
      mode: 'Group',
    });
    second.flush(withServices({ sessionServices: [speech, { ...speech, id: 'v2' }] }, 8));
    await page.render();
    await dialogGone(page);
    expect(page.el.querySelectorAll('app-session-service-item')).toHaveLength(2);
  });

  it('adds a support service with who is responsible from the staff', async () => {
    const page = await opened();
    await tick(page, 'Social support', 'support');
    await page.click(fillButton(page));
    await chooseStaff(page, sara);
    await page.click(page.button('iep.services.add.send', dialog()!));
    page.http.expectNone(`${IEP}/support-services`);
    await typeIn(page, 'goal-new', ' Joins in play ');
    await typeIn(page, 'activities-new', 'A meeting every week');
    await page.click(page.button('iep.services.add.send', dialog()!));
    const post = page.http.expectOne(`${IEP}/support-services`);
    expect(post.request.body).toEqual({
      serviceId: 'so',
      goal: 'Joins in play',
      activities: 'A meeting every week',
      startDate: null,
      endDate: null,
      responsibleId: 'u1',
      outsideCentre: null,
    });
    post.flush(withServices({ supportServices: [social] }, 7));
    await page.render();
    await dialogGone(page);
  });

  it('offers nobody from the first key until the answer, in the search for who is responsible', async () => {
    const page = await opened();
    await tick(page, 'Social support', 'support');
    await page.click(fillButton(page));
    const staff = (r: { url: string }) => r.url === `${IEP}/services/staff`;
    const found = (...items: object[]) => ({ items, page: 1, pageSize: 20, totalCount: 1 });
    const texts = () =>
      [...document.querySelectorAll('mat-option')].map((o) => o.textContent!.trim());
    page.http.expectOne(staff).flush(found(sara));
    document.querySelector('#staff-new')!.dispatchEvent(new Event('focusin'));
    await page.render();
    expect(texts()).toEqual(['Sara']);

    await typeIn(page, 'staff-new', 'Al');
    expect(texts()).toEqual(['common.searching']);
    const request = await requestTo(page, staff);
    expect(request.request.params.get('search')).toBe('Al');
    expect(texts()).toEqual(['common.searching']);
    request.flush(found(ali));
    await page.render();
    expect(texts()).toEqual(['Ali']);
  });

  it('can skip one, and says which the IEP has already', async () => {
    const page = await opened(withServices({ sessionServices: [speech] }));
    expect(rows()[0].textContent).toContain('iep.services.offer.onTheIep');
    await tick(page, 'Speech therapy', 'session');
    await tick(page, 'Resource room', 'session');
    await page.click(fillButton(page));
    await page.click(page.button('iep.services.offer.skip', dialog()!));
    expect(dialog()!.querySelector('h3')!.textContent).toContain('Resource room');
    await page.click(page.button('iep.services.offer.skip', dialog()!));
    await dialogGone(page);
    page.http.expectNone(`${IEP}/session-services`);
  });

  it('keeps what was typed when somebody else was faster', async () => {
    const page = await opened();
    await tick(page, 'Resource room', 'session');
    await page.click(fillButton(page));
    await choose(page, 'provider-new', 'Ali');
    await typeIn(page, 'per-week-new', '4');
    await page.click(page.button('iep.services.add.send', dialog()!));
    page.http.expectOne(`${IEP}/session-services`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(withServices({}, 9));
    await page.render();
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain('iep.errors.conflict');
    await page.click(page.button('iep.services.add.send', dialog()!));
    const again = page.http.expectOne(`${IEP}/session-services`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toMatchObject({ providerId: 'u3', sessionsPerWeek: 4 });
  });

  it('goes when the IEP can no longer be changed, and the page says why', async () => {
    const page = await opened();
    await tick(page, 'Resource room', 'session');
    await page.click(fillButton(page));
    await choose(page, 'provider-new', 'Ali');
    await page.click(page.button('iep.services.add.send', dialog()!));
    page.http
      .expectOne(`${IEP}/session-services`)
      .flush({ code: 'iep.ieps.not_open' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush({ ...readOnly(withServices({}, 9)), status: 'Cancelled' });
    await page.render();
    await dialogGone(page);
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.ieps.not_open',
    );
  });

  it('asks before the page is left with something ticked', async () => {
    const page = await opened();
    page.confirms.answer = false;
    await tick(page, 'Resource room');
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    expect(page.router.url).toBe('/iep/ieps/i1');
  });

  it('is where the warning about a missing session service leads, with the provider chosen', async () => {
    const page = await openPlan(withServices({ responsibleWithoutService: [ali] }));
    await page.click(page.button('iep.services.warning.add'));
    await answerOffer(page, [speechTherapy, room]);
    await tick(page, 'Resource room');
    await page.click(fillButton(page));
    await page.click(page.button('iep.services.add.send', dialog()!));
    expect(page.http.expectOne(`${IEP}/session-services`).request.body).toMatchObject({
      serviceId: 'rr',
      providerId: 'u3',
    });
  });
});

describe('suggesting a support service', () => {
  it('is for a care team member, who adds nothing and is not asked for the type', async () => {
    const page = await opened(teamMember(withServices()));
    expect(page.button('iep.services.add.open')).toBeUndefined();
    await tick(page, 'Social support');
    expect(dialog()!.querySelector('mat-radio-group')).toBeNull();
    await page.click(fillButton(page));
    await chooseStaff(page, sara);
    await typeIn(page, 'goal-new', 'Joins in play');
    await typeIn(page, 'activities-new', 'A meeting every week');
    await page.click(page.button('iep.services.suggest.send', dialog()!));
    const post = page.http.expectOne(`${IEP}/suggestions/support-services`);
    expect(post.request.body).toMatchObject({ serviceId: 'so', responsibleId: 'u1' });
  });

  it('is not offered to a Supervisor, who adds one instead', async () => {
    const page = await openPlan(withServices());
    expect(page.button('iep.services.suggest.open')).toBeUndefined();
    expect(page.button('iep.services.add.open')).toBeDefined();
  });
});
