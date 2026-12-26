import { ConfirmedDecision, Proposal, SectionDetails } from './data-access/section-models';
import { openSectionPage } from './testing/open-section';
import {
  mona,
  quantityItem,
  ratingItem,
  readOnly,
  sara,
  section,
  yesNoItem,
} from './testing/sections';

const T = 'diagnosis.sections.proposals';

const proposal: Proposal = {
  decision: 'Monitor',
  priority: 1,
  note: 'Seen at home',
  isNoteInternal: true,
  proposedBy: mona,
  proposedAt: '2026-03-09T08:00:00Z',
};
const decision: ConfirmedDecision = {
  decision: 'AddToIep',
  priority: 3,
  note: 'Start with this',
  isNoteInternal: false,
  confirmedBy: sara,
  confirmedAt: '2026-03-12T08:00:00Z',
};

/** The decision for each item of a signed section, once the diagnosis is approved. */
const approved: SectionDetails = {
  ...section,
  ...readOnly,
  diagnosisState: 'Approved',
  state: 'Signed',
  signedBy: mona,
  signedAt: '2026-03-09T08:00:00Z',
  items: [
    { ...ratingItem, rating: 5, isWeakPoint: true, proposal, decision },
    {
      ...quantityItem,
      value: 9.5,
      isWeakPoint: true,
      proposal: { ...proposal, priority: 2, note: null },
      decision: { ...decision, decision: 'NoAction', priority: null, note: null },
    },
    {
      ...yesNoItem,
      answer: 'No',
      isWeakPoint: true,
      decision: { ...decision, decision: 'Monitor', priority: 1, note: null },
    },
  ],
};

const rows = (el: HTMLElement) =>
  [...el.querySelectorAll<HTMLElement>('app-section-proposals .proposal')].map((row) => ({
    name: row.querySelector('.name')!.textContent!.trim(),
    proposed: row.querySelector('.proposed')!.textContent!,
    confirmed: row.querySelector('.confirmed')?.textContent ?? null,
  }));

describe('the decisions on a section of an approved diagnosis', () => {
  it('show who proposed and who confirmed each, by the confirmed priority', async () => {
    const { el } = await openSectionPage(approved);
    const [first, changed, last] = rows(el);
    expect([first, changed, last].map((r) => r.name)).toEqual([
      'يلتفت لاسمه',
      'يسمي الصور',
      'يركز',
    ]);

    expect(changed.proposed).toContain(`${T}.decisions.Monitor`);
    expect(changed.proposed).toContain('Seen at home');
    expect(changed.proposed).toContain('منى');
    expect(changed.proposed).toContain('09/03/2026');
    expect(changed.confirmed).toContain(`${T}.decisions.AddToIep`);
    expect(changed.confirmed).toContain('3');
    expect(changed.confirmed).toContain('Start with this');
    expect(changed.confirmed).toContain('سارة');
    expect(changed.confirmed).toContain('12/03/2026');
    expect(last.confirmed).toContain(`${T}.decisions.NoAction`);
  });

  it('say that nobody proposed one, without leaving it to the Supervisor any more', async () => {
    const { el } = await openSectionPage(approved);
    const [first] = rows(el);
    expect(first.proposed).toContain(`${T}.noneProposed`);
    expect(first.proposed).not.toMatch(/proposals\.none(?!Proposed)/);
    expect(first.confirmed).toContain('سارة');
  });

  it('come with a note that the diagnosis is approved, and no form or button', async () => {
    const { el } = await openSectionPage(approved);
    expect(el.querySelector('.state-note')!.textContent).toContain(
      'diagnosis.educational.approvedNote',
    );
    expect(el.querySelectorAll('.content form')).toHaveLength(0);
    expect(el.querySelectorAll('.content button')).toHaveLength(0);
  });

  it('are only proposed while the diagnosis is not approved', async () => {
    const { el } = await openSectionPage({
      ...approved,
      diagnosisState: 'Submitted',
      items: [{ ...approved.items[0], decision: null }],
    });
    expect(rows(el)[0].proposed).toContain('منى');
    expect(rows(el)[0].confirmed).toBeNull();
    expect(el.querySelector('.state-note')).toBeNull();
  });
});
