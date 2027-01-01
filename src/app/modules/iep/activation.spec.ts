import { TestBed } from '@angular/core/testing';
import { canBePressed } from '@shared/testing';
import { IepActivation } from './data-access/activation-models';
import { GuardianPart, Iep } from './data-access/models';
import {
  activated,
  addedSection,
  draft,
  entry,
  noSections,
  objective,
  readOnly,
  ready,
  sara,
  speech,
  started,
  summary,
  teamMeeting,
  timetable,
  written,
} from './testing/iep-data';
import { ACTIVATION, API, CONFLICT, HISTORY, IEP, openIep, openPlan } from './testing/open-iep';
import { Opened, checkboxOf, dialog, dialogGone, typeIn } from './testing/page-actions';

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
const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-activation-card')!;
/** What is needed, above the list of the sections. */
const needs = (p: Opened) => p.el.querySelector<HTMLElement>('app-activation-needs')!;
const facts = (p: Opened) => p.el.querySelector<HTMLElement>('.facts')!;

const openDraft = (standing: Partial<IepActivation> = {}, iep: Iep = started) =>
  openPlan(iep, [], undefined, { ...ready, ...standing });

async function openDialog(standing: Partial<IepActivation> = {}, iep: Iep = started) {
  const page = await openDraft(standing, iep);
  await page.click(page.button('iep.activation.open', card(page)));
  return page;
}
const activateButton = (p: Opened) => p.button('iep.activation.activate', dialog()!)!;
const radio = (text: string) =>
  [...dialog()!.querySelectorAll('mat-radio-button')].find((r) => r.textContent!.includes(text))!;
const pick = (p: Opened, text: string) => p.click(radio(text).querySelector('input'));
const isPicked = (text: string) => radio(text).querySelector('input')!.checked;
const isTicked = (part: string) => checkboxOf(dialog()!, `iep.guardianParts.${part}`).checked;

/** Refuses the activation, and answers what the page then reads again. */
async function refuse(p: Opened, problem: object, now: Iep, standing: IepActivation = ready) {
  p.http.expectOne(`${IEP}/activate`).flush(problem, { status: 409, statusText: 'Conflict' });
  await p.render();
  p.http.expectOne(IEP).flush({ ...now });
  await p.render();
  if (now.canActivate) p.http.expectOne(ACTIVATION).flush(standing);
  await p.render();
}

describe('what a Draft still needs', () => {
  it('stands on the page, and each thing leads to its place', async () => {
    const page = await openDraft({
      missing: ['Placement', 'ApprovedObjective', 'SessionService'],
    });
    const leads = [...needs(page).querySelectorAll<HTMLElement>('li button')];
    expect(leads.map(words)).toEqual([
      'iep.activation.missing.Placement',
      'iep.activation.missing.ApprovedObjective',
      'iep.activation.missing.SessionService',
    ]);
    const places = [];
    for (const lead of leads) {
      await page.click(lead);
      places.push(words(document.activeElement));
    }
    expect(places).toEqual([
      'iep.placement.title',
      'Reads ten words',
      'iep.services.session.title',
    ]);
  });

  it.each([
    ['one that is approved before one that waits', [written, objective], 'Reads ten words'],
    ['one that waits for approval', [written], 'Reads the names of friends'],
    ['where one is added when there is none', [], 'iep.offer.title'],
  ])('leads for an objective to %s', async (_, objectives, place) => {
    const [goal] = started.academicServices;
    const page = await openDraft(
      { missing: ['ApprovedObjective'] },
      { ...started, academicServices: [{ ...goal, objectives }] },
    );
    await page.click(needs(page).querySelector<HTMLElement>('li button'));
    expect(words(document.activeElement)).toBe(place);
  });

  it('leads to a required section', async () => {
    const section = { ...addedSection, state: 'Required' as const };
    const page = await openDraft(
      { missing: ['TransitionPlan'] },
      {
        ...started,
        sections: { ...noSections, transitionPlan: { ...noSections.transitionPlan, section } },
      },
    );
    await page.click(needs(page).querySelector<HTMLElement>('li button'));
    expect(words(document.activeElement)).toBe('iep.sections.names.TransitionPlan');
  });

  it('is right again after an edit', async () => {
    const page = await openDraft({ missing: ['Placement'] });
    const placement = page.el.querySelector<HTMLElement>('app-placement-card')!;
    await page.click(page.button('iep.placement.choose', placement));
    await page.click(placement.querySelector<HTMLElement>('input[type=radio]'));
    await page.click(page.button('common.save', placement));
    page.http.expectOne(`${IEP}/placement`).flush({
      ...started,
      version: 7,
      placement: { kind: 'SpecialClass', periodsPerWeek: null, sharedActivities: null },
    });
    await page.render();
    page.http.expectOne(ACTIVATION).flush(ready);
    await page.render();
    expect(card(page).textContent).toContain('iep.activation.ready');
    expect(card(page).querySelector('li')).toBeNull();
  });

  it('is not asked for, nor shown, to who may not activate it', async () => {
    const page = await openPlan(readOnly(started));
    page.http.expectNone(ACTIVATION);
    expect(card(page).querySelector('section')).toBeNull();
  });

  it('can be read again when it failed', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush(started);
    await page.render();
    page.http.expectOne(ACTIVATION).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    const failed = page.el.querySelector<HTMLElement>('app-activation-card')!;
    await page.click(page.button('common.retry', failed));
    page.http.expectOne(IEP).flush({ ...started });
    await page.render();
    page.http.expectOne(ACTIVATION).flush(ready);
    await page.render();
    expect(failed.textContent).toContain('iep.activation.ready');
  });
});

describe('activating an IEP', () => {
  it('is one step, with the proposed end date and the parts of the settings', async () => {
    const page = await openDialog();
    expect(dialog()!.textContent).toContain('iep.activation.whatItDoes');
    expect(valueOf(dialog()!, 'iep.startDate')).toBe('12/03/2026 · iep.activation.today');
    expect(isPicked('11/09/2026')).toBe(true);
    expect(words(radio('11/09/2026'))).toContain('iep.activation.proposed');
    expect(words(radio('30/04/2026'))).toContain('Second term');
    const groups = [...dialog()!.querySelectorAll('[role=group]')];
    expect(groups.map((g) => g.querySelectorAll('mat-checkbox').length)).toEqual([2, 12]);
    expect(isTicked('Services') && isTicked('Progress')).toBe(true);
    expect(isTicked('MedicalInformation')).toBe(false);
    expect(dialog()!.textContent).toContain('iep.guardianView.never');
    expect(dialog()!.textContent).toContain('iep.guardianView.readPresentLevel');

    await page.click(activateButton(page));
    const post = page.http.expectOne(`${IEP}/activate`);
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    expect(post.request.body).toEqual({
      endDate: '2026-09-11',
      guardianSees: ['Services', 'Progress'],
    });
    post.flush(activated);
    await page.render();
    await dialogGone(page);
    expect(valueOf(facts(page), 'iep.status')).toBe('iep.statuses.Active');
    expect(words(document.activeElement)).toBe('iep.about');
    page.http.expectNone(ACTIVATION);
  });

  it("takes a term's end, and the parts that were ticked", async () => {
    const page = await openDialog();
    await pick(page, '25/06/2026');
    await page.click(checkboxOf(dialog()!, 'iep.guardianParts.Progress'));
    await page.click(checkboxOf(dialog()!, 'iep.guardianParts.GoalsAndObjectives'));
    await page.click(activateButton(page));
    expect(page.http.expectOne(`${IEP}/activate`).request.body).toEqual({
      endDate: '2026-06-25',
      guardianSees: ['GoalsAndObjectives', 'Services'],
    });
  });

  it('takes any other day that is not before the start', async () => {
    const page = await openDialog();
    expect(dialog()!.querySelector('#iep-end-date')).toBeNull();
    await pick(page, 'iep.activation.otherDay');
    await page.click(activateButton(page));
    expect(dialog()!.textContent).toContain('validation.required');
    await typeIn(page, 'iep-end-date', '2026-03-11');
    await page.click(activateButton(page));
    expect(dialog()!.textContent).toContain('iep.services.endsBeforeStart');
    page.http.expectNone(`${IEP}/activate`);
    await typeIn(page, 'iep-end-date', '2026-05-01');
    await page.click(activateButton(page));
    expect(page.http.expectOne(`${IEP}/activate`).request.body.endDate).toBe('2026-05-01');
  });

  it('shows a proposed date that is the end of a term once', async () => {
    await openDialog({ endDate: '2026-06-25' });
    expect(dialog()!.querySelectorAll('mat-radio-button')).toHaveLength(3);
    expect(words(radio('25/06/2026'))).toContain('Third term');
    expect(words(radio('25/06/2026'))).toContain('iep.activation.proposed');
    expect(isPicked('25/06/2026')).toBe(true);
  });

  it('asks for the last day, and says why, when none is proposed', async () => {
    const page = await openDialog({ endDate: null, termEnds: [] });
    expect(dialog()!.textContent).toContain('iep.activation.noEnd');
    expect(dialog()!.querySelector('mat-radio-button')).toBeNull();
    await page.click(activateButton(page));
    page.http.expectNone(`${IEP}/activate`);
    await typeIn(page, 'iep-end-date', '2026-12-31');
    await page.click(activateButton(page));
    expect(page.http.expectOne(`${IEP}/activate`).request.body.endDate).toBe('2026-12-31');
  });

  it('is held back while something is missing, says why, and leads to it', async () => {
    const page = await openDialog({ missing: ['Placement'] });
    const button = activateButton(page);
    expect(button.disabled).toBe(true);
    const why = document.getElementById(button.getAttribute('aria-describedby')!);
    expect(words(why)).toBe('iep.activation.blocked.missing');
    await page.click(page.button('iep.activation.missing.Placement', dialog()!));
    await dialogGone(page);
    expect(words(document.activeElement)).toBe('iep.placement.title');
  });

  it('is not held back by the warnings, which stand apart', async () => {
    const page = await openDialog({
      warnings: [
        { kind: 'NoAccommodation', specialization: null, diagnosis: null },
        {
          kind: 'UncoveredSpecialization',
          specialization: entry('x1', 'نطق', 'Speech'),
          diagnosis: null,
        },
      ],
    });
    const lines = [...dialog()!.querySelectorAll('.warnings li')].map(words);
    expect(lines).toEqual([
      'iep.activation.warnings.NoAccommodation',
      'iep.activation.warnings.UncoveredSpecialization Speech',
    ]);
    expect(dialog()!.querySelector('.obstacles')).toBeNull();
    expect(canBePressed(activateButton(page))).toBe(true);
  });

  it.each(['NotEligible', 'UnderObservation'] as const)(
    'says first that the last approved diagnosis is %s, links to it, and is not held back',
    async (outcome) => {
      const page = await openDialog({
        warnings: [
          { kind: 'NoLongerEligible', specialization: null, diagnosis: { id: 'e7', outcome } },
          { kind: 'NoAccommodation', specialization: null, diagnosis: null },
        ],
      });
      const [first] = dialog()!.querySelectorAll('.warnings li');
      expect(words(first)).toContain('iep.activation.warnings.NoLongerEligible');
      expect(words(first)).toContain(`diagnosis.approval.outcomes.${outcome}`);
      expect(first.querySelector('a')!.getAttribute('href')).toBe(
        '/diagnosis/educational-diagnoses/e7',
      );
      expect(dialog()!.querySelectorAll('.warnings a')).toHaveLength(1);
      expect(canBePressed(activateButton(page))).toBe(true);
    },
  );

  it('is held back when the student left, which is said on the page and in the dialog and leads nowhere', async () => {
    const page = await openDialog({ missing: ['StudentLeft', 'Placement'] });
    for (const root of [needs(page), dialog()!]) {
      const obstacles = root.querySelector('app-activation-obstacles')!;
      expect(words(obstacles.querySelector('.alert'))).toBe('iep.activation.studentLeft');
      expect(obstacles.querySelector('.alert')!.querySelector('button, a')).toBeNull();
      // Apart from what can be put right.
      expect([...obstacles.querySelectorAll('li')].map(words)).toEqual([
        'iep.activation.missing.Placement',
      ]);
    }
    const button = activateButton(page);
    expect(button.disabled).toBe(true);
    const why = document.getElementById(button.getAttribute('aria-describedby')!);
    expect(words(why)).toBe('iep.activation.blocked.studentLeft');
  });

  it('does not say that something is still needed when only the student left, and the Draft stays open to edits', async () => {
    const page = await openDraft({ missing: ['StudentLeft'] });
    expect(words(needs(page))).toContain('iep.activation.studentLeft');
    expect(words(card(page))).not.toContain('iep.activation.stillNeeded');
    expect(words(card(page))).not.toContain('iep.activation.ready');
    const placement = page.el.querySelector<HTMLElement>('app-placement-card')!;
    expect(page.button('iep.placement.choose', placement)).toBeDefined();
  });

  it('says that the student left when they did so meanwhile', async () => {
    const page = await openDialog();
    await page.click(activateButton(page));
    page.http
      .expectOne(`${IEP}/activate`)
      .flush({ code: 'iep.activation.student_left' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    const said = () => words(dialog()!.querySelector('.obstacles'));
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe(
      'iep.errors.activation.student_left',
    );
    // At once, before the page was read again.
    expect(said()).toContain('iep.activation.studentLeft');
    page.http.expectOne(IEP).flush({ ...started, version: 9 });
    await page.render();
    page.http.expectOne(ACTIVATION).flush({ ...ready, missing: ['StudentLeft'] });
    await page.render();
    expect(said()).toContain('iep.activation.studentLeft');
    expect(activateButton(page).disabled).toBe(true);
  });

  const ends: IepActivation['ends'] = {
    id: 'i0',
    startDate: '2025-09-01',
    endDate: '2026-04-30',
    rejected: [{ kind: 'PendingObjective', id: 'o7', name: written.performance, section: null }],
    unfinished: [{ kind: 'EmptySection', id: null, name: null, section: 'FamilyRole' }],
  };
  const CONFIRM = 'iep.activation.ends.confirm';

  it('names the unfinished sessions of the Active IEP too, each with the way to its page', async () => {
    const ofSession = {
      ...{ id: 'x3', name: { ar: 'نطق', en: 'Speech therapy' }, section: null },
      ...{ sessionId: 'x3', sessionNumber: 3 },
    };
    await openDialog({
      activeIepId: 'i0',
      ends: {
        ...ends,
        rejected: [{ ...ofSession, kind: 'SessionChange', id: 'c1' }],
        unfinished: [{ ...ofSession, kind: 'DraftSession' }],
      },
    });
    const links = [...dialog()!.querySelectorAll('.ends li a')];
    expect(links.map(words)).toEqual([
      'iep.ending.unfinished.SessionChange Speech therapy 3',
      'iep.ending.unfinished.DraftSession Speech therapy 3',
    ]);
    expect(links[0].getAttribute('href')).toBe('/iep/sessions/x3');
  });

  it('completes the Active IEP at the same moment, which is said and has to be confirmed', async () => {
    const page = await openDialog({ activeIepId: 'i0', ends });
    for (const root of [card(page), dialog()!]) {
      const link = root.querySelector('app-iep-link a')!;
      expect(link.getAttribute('href')).toBe('/iep/ieps/i0');
      expect(words(link)).toBe('iep.next.link 01/09/2025 30/04/2026');
    }
    expect(dialog()!.querySelector('.obstacles')).toBeNull();
    // They are on another page, so nothing here leads to them.
    expect([...dialog()!.querySelectorAll('.ends li')].map(words)).toEqual([
      'iep.ending.unfinished.PendingObjective Reads the names of friends',
      'iep.activation.missing.FamilyRole',
    ]);
    expect(dialog()!.querySelector('.ends li button')).toBeNull();

    const button = activateButton(page);
    expect(button.disabled).toBe(true);
    const why = document.getElementById(button.getAttribute('aria-describedby')!);
    expect(words(why)).toBe('iep.activation.blocked.confirmEnd');
    await page.click(checkboxOf(dialog()!, CONFIRM));
    await page.click(button);
    expect(page.http.expectOne(`${IEP}/activate`).request.body).toEqual({
      endDate: '2026-09-11',
      guardianSees: ['Services', 'Progress'],
      endsIepId: 'i0',
    });
  });

  it('names no IEP to complete when none is Active', async () => {
    const page = await openDialog();
    expect(dialog()!.querySelector('.ends')).toBeNull();
    await page.click(activateButton(page));
    expect(page.http.expectOne(`${IEP}/activate`).request.body).not.toHaveProperty('endsIepId');
  });

  it('shows what a refusal names, before and after the page is read again', async () => {
    const page = await openDialog();
    await pick(page, '25/06/2026');
    await page.click(activateButton(page));
    page.http
      .expectOne(`${IEP}/activate`)
      .flush(
        { code: 'iep.activation.incomplete', missing: ['SessionService'] },
        { status: 409, statusText: 'Conflict' },
      );
    await page.render();
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.activation.incomplete',
    );
    expect(dialog()!.querySelector('.obstacles')!.textContent).toContain(
      'iep.activation.missing.SessionService',
    );
    page.http.expectOne(IEP).flush({ ...started, version: 9 });
    await page.render();
    page.http.expectOne(ACTIVATION).flush({ ...ready, missing: ['SessionService', 'Placement'] });
    await page.render();
    expect(dialog()!.querySelectorAll('.obstacles li')).toHaveLength(2);
    expect(activateButton(page).disabled).toBe(true);
    // What was chosen stays.
    expect(isPicked('25/06/2026')).toBe(true);
  });

  it('asks for the confirmation again when another IEP is Active by now', async () => {
    const page = await openDialog({ activeIepId: 'i0', ends });
    await page.click(checkboxOf(dialog()!, CONFIRM));
    await page.click(activateButton(page));
    page.http
      .expectOne(`${IEP}/activate`)
      .flush(
        { code: 'iep.activation.another_active', activeIepId: 'i5' },
        { status: 409, statusText: 'Conflict' },
      );
    await page.render();
    // Not before it is known what would end.
    expect(activateButton(page).disabled).toBe(true);
    page.http.expectOne(IEP).flush({ ...started, version: 9 });
    await page.render();
    page.http
      .expectOne(ACTIVATION)
      .flush({ ...ready, activeIepId: 'i5', ends: { ...ends, id: 'i5' } });
    await page.render();
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.activation.ends.confirmAgain');
    expect(checkboxOf(dialog()!, CONFIRM).checked).toBe(false);
    expect(activateButton(page).disabled).toBe(true);
    await page.click(checkboxOf(dialog()!, CONFIRM));
    await page.click(activateButton(page));
    expect(page.http.expectOne(`${IEP}/activate`).request.body.endsIepId).toBe('i5');
  });

  it('asks for it again when something else would be rejected than what was confirmed', async () => {
    const page = await openDialog({ activeIepId: 'i0', ends });
    await page.click(checkboxOf(dialog()!, CONFIRM));
    await page.click(activateButton(page));
    page.http.expectOne(`${IEP}/activate`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...started, version: 9 });
    await page.render();
    page.http
      .expectOne(ACTIVATION)
      .flush({ ...ready, activeIepId: 'i0', ends: { ...ends, rejected: [] } });
    await page.render();
    expect(checkboxOf(dialog()!, CONFIRM).checked).toBe(false);
  });

  it('is sent again with the newest version after a conflict', async () => {
    const page = await openDialog();
    await page.click(checkboxOf(dialog()!, 'iep.guardianParts.Progress'));
    await page.click(activateButton(page));
    page.http.expectOne(`${IEP}/activate`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...started, version: 9 });
    await page.render();
    page.http.expectOne(ACTIVATION).flush({ ...ready, endDate: '2026-10-11' });
    await page.render();
    expect(dialog()!.textContent).toContain('iep.errors.conflict');
    // The end date was not touched, so it is the newest.
    expect(isPicked('11/10/2026')).toBe(true);
    await page.click(activateButton(page));
    const again = page.http.expectOne(`${IEP}/activate`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toEqual({ endDate: '2026-10-11', guardianSees: ['Services'] });
  });

  it('keeps only the parts that were toggled, when the settings select others by now', async () => {
    const page = await openDialog();
    await page.click(checkboxOf(dialog()!, 'iep.guardianParts.Placement'));
    await page.click(activateButton(page));
    page.http.expectOne(`${IEP}/activate`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...started, version: 9 });
    await page.render();
    page.http
      .expectOne(ACTIVATION)
      .flush({ ...ready, guardianSees: ['Services', 'Accommodations'] });
    await page.render();
    await page.click(activateButton(page));
    expect(page.http.expectOne(`${IEP}/activate`).request.body.guardianSees).toEqual([
      'Services',
      'Accommodations',
      'Placement',
    ]);
  });

  it('gives way to the Active IEP when somebody else activated it first', async () => {
    const page = await openDialog();
    await page.click(activateButton(page));
    await refuse(page, { code: 'iep.activation.draft_only' }, activated);
    await dialogGone(page);
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.activation.draft_only');
    expect(valueOf(facts(page), 'iep.status')).toBe('iep.statuses.Active');
  });

  it('asks before the page is left with something chosen in it', async () => {
    const page = await openDialog();
    await pick(page, '25/06/2026');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });
});

describe('an Active IEP', () => {
  it('shows its dates, and nothing that only a Draft has', async () => {
    const page = await openPlan(activated);
    expect(valueOf(facts(page), 'iep.startDate')).toBe('12/03/2026');
    expect(valueOf(facts(page), 'iep.endDate')).toBe('25/06/2026');
    expect(valueOf(facts(page), 'iep.activateBy')).toBeUndefined();
    expect(card(page).querySelector('section')).toBeNull();
    page.http.expectNone(ACTIVATION);
  });

  it('has its dates in the list of the student', async () => {
    const page = await openIep('/iep/students/s1');
    const active = { ...summary, status: 'Active', startDate: '2026-03-12', endDate: '2026-06-25' };
    page.http.expectOne(`${API}/students/s1/ieps`).flush([active, { ...summary, id: 'i2' }]);
    await page.render();
    const [first, second] = page.el.querySelectorAll('.card');
    expect(valueOf(first, 'iep.startDate')).toBe('12/03/2026');
    expect(valueOf(first, 'iep.endDate')).toBe('25/06/2026');
    expect(valueOf(first, 'iep.activateBy')).toBeUndefined();
    expect(valueOf(second, 'iep.startDate')).toBeUndefined();
  });

  it('lends its dates to a service without them, and says so', async () => {
    const services = {
      ...activated.services,
      sessionServices: [{ ...speech, endDate: '2026-05-01', totalSessions: 16 }],
    };
    const page = await openPlan({ ...activated, services });
    const item = page.el.querySelector('app-session-service-item')!;
    expect(words(item.querySelector('app-service-days'))).toBe(
      'iep.services.startDate: 12/03/2026 · iep.services.ofTheIep iep.services.endDate: 01/05/2026',
    );
    expect(valueOf(item, 'iep.services.total')).toBe('16 · iep.services.calculated');
  });

  it('says why a service outside its dates has no sessions', async () => {
    const outside = { ...speech, startDate: '2026-09-01', totalSessions: 0 };
    const page = await openPlan({
      ...activated,
      services: { ...activated.services, sessionServices: [outside] },
    });
    expect(valueOf(page.el.querySelector('app-session-service-item')!, 'iep.services.total')).toBe(
      '0 · iep.services.outsideTheIep',
    );
  });

  it('has no settings that only the activation uses, and sends them as they were', async () => {
    const page = await openPlan(activated);
    const settings = page.el.querySelector<HTMLElement>('app-settings-card')!;
    expect(valueOf(settings, 'iep.settings.length')).toBeUndefined();
    expect(valueOf(settings, 'iep.settings.guardianSees')).toBeUndefined();
    expect(valueOf(settings, 'iep.settings.graceDays')).toBe('7 days');
    await page.click(page.button('iep.edit', settings));
    expect(settings.querySelector('#guardianSees, #length, #lengthMonths')).toBeNull();
    expect(settings.textContent).not.toContain('iep.settingsCard.byHandHint');
    await page.click(settings.querySelector<HTMLElement>('#consultation'));
    const offered = [...document.querySelectorAll('mat-option')].map(words);
    expect(offered).toEqual(['iep.sectionStates.Hidden', 'iep.sectionStates.Shown']);
    await typeIn(page, 'graceDays', '10');
    await page.click(page.button('common.save', settings));
    expect(page.http.expectOne(`${IEP}/settings`).request.body.settings).toMatchObject({
      length: 'Months',
      lengthMonths: 6,
      guardianSees: ['Progress'],
      graceDays: 10,
    });
  });

  it('has the activation in its history, in words', async () => {
    const value = (text: string) => ({ value: text, ar: null, en: null });
    const change = (field: string, before: string | null, after: string) => ({
      field,
      before: before === null ? null : value(before),
      after: value(after),
      of: null,
    });
    const line = { by: sara, at: '2026-03-12T08:00:00Z' };
    const page = await openPlan(activated, [
      {
        ...line,
        id: 'h2',
        kind: 'GuardianViewChanged',
        changes: [change('guardianView', 'Services,Progress', '')],
      },
      {
        ...line,
        id: 'h1',
        kind: 'Activated',
        changes: [
          change('status', 'Draft', 'Active'),
          change('startDate', null, '2026-03-12'),
          change('endDate', null, '2026-06-25'),
          change('guardianView', null, 'Services,Progress'),
        ],
      },
    ]);
    const [later, first] = [...page.el.querySelectorAll('app-history-card ol > li')];
    expect(words(first)).toContain('iep.history.fields.startDate: 12/03/2026');
    expect(words(first)).not.toContain('iep.services.ofTheIep');
    expect(words(first)).toContain(
      'iep.history.fields.guardianView: iep.guardianParts.Services and iep.guardianParts.Progress',
    );
    expect(words(later)).toContain('iep.history.kinds.GuardianViewChanged');
    expect(words(later)).toContain('iep.history.change');
  });
});

describe('what the guardian sees', () => {
  const view = (p: Opened) => p.el.querySelector<HTMLElement>('app-guardian-view-card')!;

  it('is nothing before the activation, which a Draft says beside its settings', async () => {
    const page = await openPlan(readOnly(started));
    expect(view(page)).toBeNull();
    expect(page.el.querySelector('app-settings-card')!.textContent).toContain(
      'iep.settingsCard.guardianHint',
    );
  });

  it('is shown to every reader, with who confirmed it and when', async () => {
    const page = await openPlan(readOnly(activated));
    expect(words(view(page))).toContain(
      'iep.guardianParts.Services and iep.guardianParts.Progress',
    );
    expect(words(view(page))).toContain('Sara · 12/03/2026 11:00');
    expect(view(page).querySelector('button')).toBeNull();
    expect(page.el.textContent).not.toContain('iep.settingsCard.guardianHint');
  });

  it('is changed by a Supervisor, all parts together', async () => {
    const page = await openPlan(activated);
    await page.click(page.button('iep.edit', view(page)));
    expect(view(page).textContent).not.toContain('PhotosVideosAndFiles');
    expect(view(page).textContent).toContain('iep.guardianView.progress');
    expect(view(page).textContent).toContain('iep.guardianView.sessionDetails');
    expect(view(page).textContent).toContain('iep.guardianView.readPresentLevel');
    expect(view(page).textContent).not.toContain('iep.guardianView.willBeTold');
    await page.click(checkboxOf(view(page), 'iep.guardianParts.Progress'));
    await page.click(checkboxOf(view(page), 'iep.guardianParts.Services'));
    await page.click(page.button('common.save', view(page)));
    const put = page.http.expectOne(`${IEP}/guardian-view`);
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body).toEqual({ guardianSees: [] });
    put.flush({
      ...activated,
      guardianView: { ...activated.guardianView!, parts: [] },
      version: 8,
    });
    await page.render();
    expect(words(view(page))).toContain('iep.guardianSeesNothing');
    await page.click(page.button('iep.edit', view(page)));
    expect(view(page).textContent).toContain('iep.guardianView.willBeTold');
  });

  it('keeps what was ticked after a conflict', async () => {
    const page = await openPlan(activated);
    await page.click(page.button('iep.edit', view(page)));
    await page.click(checkboxOf(view(page), 'iep.guardianParts.Placement'));
    await page.click(page.button('common.save', view(page)));
    page.http.expectOne(`${IEP}/guardian-view`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...activated, version: 9 });
    await page.render();
    expect(view(page).querySelector('[role=alert]')!.textContent).toContain('iep.errors.conflict');
    expect(checkboxOf(view(page), 'iep.guardianParts.Placement').checked).toBe(true);
  });

  describe('changed by two Supervisors at once', () => {
    const seeing = (parts: GuardianPart[], version = 7): Iep => ({
      ...activated,
      guardianView: { ...activated.guardianView!, parts },
      version,
    });
    /** One of them toggles these parts and saves. Meanwhile the other has saved `newest`. */
    async function bothSave(
      before: GuardianPart[],
      toggled: GuardianPart[],
      newest: GuardianPart[],
    ) {
      const page = await openPlan(seeing(before));
      await page.click(page.button('iep.edit', view(page)));
      for (const part of toggled) {
        await page.click(checkboxOf(view(page), `iep.guardianParts.${part}`));
      }
      await page.click(page.button('common.save', view(page)));
      page.http.expectOne(`${IEP}/guardian-view`).flush(...CONFLICT);
      await page.render();
      page.http.expectOne(IEP).flush(seeing(newest, 9));
      await page.render();
      return page;
    }

    it('keeps the parts that this one toggled, and takes the newest of the others', async () => {
      const page = await bothSave(
        ['Services', 'Progress', 'FamilyRole'],
        ['Placement', 'FamilyRole'],
        ['Services', 'Accommodations', 'FamilyRole'],
      );
      await page.click(page.button('common.save', view(page)));
      expect(page.http.expectOne(`${IEP}/guardian-view`).request.body).toEqual({
        guardianSees: ['Services', 'Accommodations', 'Placement'],
      });
    });

    it('does not show medical information again that the other has hidden, nor asks about it', async () => {
      const page = await bothSave(['Services', 'MedicalInformation'], ['Placement'], ['Services']);
      await page.click(page.button('common.save', view(page)));
      expect(page.asked).toEqual([]);
      expect(page.http.expectOne(`${IEP}/guardian-view`).request.body).toEqual({
        guardianSees: ['Services', 'Placement'],
      });
    });

    it('asks about medical information as long as the newest IEP hides it', async () => {
      const toggled: GuardianPart[] = ['Placement', 'MedicalInformation'];
      const hidden = await bothSave(['Services'], toggled, ['Progress']);
      expect(hidden.asked).toHaveLength(1);
      await hidden.click(hidden.button('common.save', view(hidden)));
      expect(hidden.asked).toHaveLength(2);
      TestBed.resetTestingModule();

      const shown = await bothSave(['Services'], toggled, ['MedicalInformation']);
      await shown.click(shown.button('common.save', view(shown)));
      expect(shown.asked).toHaveLength(1);
    });
  });
});

describe('the team meeting', () => {
  const meeting = (p: Opened) => p.el.querySelector<HTMLElement>('app-team-meeting-card')!;
  const withMeeting: Iep = { ...started, teamMeeting };

  it('is one line and a button while there is none, and nothing for a reader', async () => {
    const page = await openPlan(started);
    expect(meeting(page).textContent).toContain('iep.teamMeeting.none');
    expect(meeting(page).querySelector('form')).toBeNull();
  });

  it('is not there for a reader while there is none', async () => {
    const page = await openPlan(readOnly(started));
    expect(meeting(page)).toBeNull();
  });

  it('is recorded, on a Draft too, with a day that is not after today', async () => {
    const page = await openPlan(started);
    await page.click(page.button('iep.teamMeeting.record', meeting(page)));
    await page.type('#meeting-held-on', '2999-01-01');
    await page.type('#meeting-attendees', ' Sara and Mona ');
    await page.click(page.button('common.save', meeting(page)));
    expect(meeting(page).textContent).toContain('iep.errors.team_meeting.in_future');
    await page.type('#meeting-held-on', '2026-03-09');
    await page.click(page.button('common.save', meeting(page)));
    const put = page.http.expectOne(`${IEP}/team-meeting`);
    expect(put.request.body).toEqual({ heldOn: '2026-03-09', attendees: 'Sara and Mona' });
    put.flush({ ...withMeeting, version: 7 });
    await page.render();
    expect(meeting(page).querySelector('#meeting-attendees')).toBeNull();
    expect(valueOf(meeting(page), 'iep.teamMeeting.heldOn')).toBe('09/03/2026');
    expect(valueOf(meeting(page), 'iep.teamMeeting.recordedBy')).toContain('Sara');
  });

  it('takes a signed copy, which replaces the one before', async () => {
    const page = await openPlan(withMeeting);
    const input = meeting(page).querySelector<HTMLInputElement>('#signed-copy')!;
    const file = new File(['x'], 'new.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await page.render();
    await page.click(page.button('iep.teamMeeting.copy.replace', meeting(page)));
    const put = page.http.expectOne(`${IEP}/team-meeting/signed-copy`);
    expect((put.request.body as FormData).get('file')).toMatchObject({ name: 'new.pdf' });
    put.flush({
      ...withMeeting,
      teamMeeting: {
        ...teamMeeting,
        signedCopy: { ...timetable, id: 'm3', fileName: 'new.pdf' },
        earlierCopies: [{ ...teamMeeting.signedCopy!, replacedAt: '2026-03-13T08:00:00Z' }],
      },
      version: 7,
    });
    await page.render();
    const earlier = meeting(page).querySelector<HTMLElement>('.earlier')!;
    expect(earlier.textContent).toContain('signed.pdf');
    await page.click(page.button('common.files.openings.show', earlier));
    page.http
      .expectOne(`${IEP}/team-meeting/signed-copies/m2/openings`)
      .flush([{ openedBy: sara, openedAt: '2026-03-13T08:00:00Z' }]);
    await page.render();
    expect(dialog()!.textContent).toContain('Sara');
  });

  it('says to a reader that a copy is gone', async () => {
    const page = await openPlan(readOnly(withMeeting));
    expect(meeting(page).querySelectorAll('button')).toHaveLength(1);
    await page.click(page.button('signed.pdf', meeting(page)));
    page.http
      .expectOne(`${IEP}/team-meeting/signed-copies/m2/file`)
      .flush(null, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(meeting(page).textContent).toContain('iep.errors.team_meeting.copy_not_found');
  });
});

describe('a Draft that nobody started', () => {
  it('opens on its first screen, and nothing is asked about its activation', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush(draft);
    await page.render();
    page.http.expectNone(ACTIVATION);
    page.http.expectNone((r) => r.url === HISTORY);
  });
});
