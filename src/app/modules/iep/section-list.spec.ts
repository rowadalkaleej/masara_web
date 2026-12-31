import { TestBed } from '@angular/core/testing';
import { expectFocusOn } from '@shared/testing';
import { addedSection, noSections, readOnly, ready, started } from './testing/iep-data';
import { openPlan } from './testing/open-iep';

type Opened = Awaited<ReturnType<typeof openPlan>>;

const list = (p: Opened) => p.el.querySelector<HTMLElement>('app-section-list nav')!;
const entries = (p: Opened) =>
  [...list(p).querySelectorAll('button')].map((entry) => entry.textContent!.trim());

describe('the list of the sections of an IEP', () => {
  it('has each card that is on the page, in its order', async () => {
    const page = await openPlan({
      ...started,
      sections: {
        ...noSections,
        familyRole: { ...noSections.familyRole, section: addedSection },
      },
    });
    expect(entries(page)).toEqual([
      'iep.about',
      'iep.activation.title',
      'iep.presentLevel.title',
      'iep.goals.academic.title',
      'iep.goals.skills.title',
      'iep.offer.title',
      'iep.services.session.title',
      'iep.services.support.title',
      'iep.accommodations.title',
      'iep.placement.title',
      'iep.sessionForms.title',
      'iep.classTimetable.title',
      'iep.sections.names.FamilyRole',
      'iep.sections.title',
      'iep.notes.staff-note.title',
      'iep.notes.medications.title',
      'diagnosis.careTeam.title',
      'iep.careTeam.responsible',
      'iep.teamMeeting.title',
      'iep.settingsCard.title',
      'iep.notes.family-priorities.title',
      'iep.notes.student-views.title',
      'iep.history.title',
    ]);
    // Each card with a title is in it.
    const titles = [...page.el.querySelectorAll('.card > h2, .card > .title > h2')];
    expect(entries(page)).toEqual(titles.map((title) => title.textContent!.trim()));
  });

  describe('of a Draft that cannot be activated yet', () => {
    const needs = (p: Opened) => p.el.querySelector<HTMLElement>('app-activation-needs')!;

    it('stands below what is still needed, which is counted and leads to its place', async () => {
      const page = await openPlan(started, [], undefined, {
        ...ready,
        missing: ['Placement', 'SessionService'],
      });
      expect(needs(page).querySelector('h2')!.textContent).toContain('iep.activation.needed 2');
      const leads = [...needs(page).querySelectorAll<HTMLElement>('button')];
      expect(leads.map((lead) => lead.textContent!.trim())).toEqual([
        'iep.activation.missing.Placement',
        'iep.activation.missing.SessionService',
      ]);
      expect(
        needs(page).compareDocumentPosition(list(page)) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      await page.click(leads[0]);
      expectFocusOn('iep.placement.title');
      expect(list(page).querySelector('[aria-current]')!.textContent).toContain(
        'iep.placement.title',
      );
    });

    it('says each thing that is needed once, and the Activation card says where it stands', async () => {
      const page = await openPlan(started, [], undefined, { ...ready, missing: ['Placement'] });
      expect(page.el.textContent.split('iep.activation.missing.Placement')).toHaveLength(2);
      expect(page.el.querySelector('app-activation-card')!.textContent).toContain(
        'iep.activation.listedAbove',
      );
    });

    it('says nothing above the list once nothing is missing, nor to who may not activate it', async () => {
      const page = await openPlan(started);
      expect(needs(page).textContent).toBe('');
      TestBed.resetTestingModule();
      const reader = await openPlan(readOnly(started));
      expect(needs(reader).textContent).toBe('');
    });
  });
});
