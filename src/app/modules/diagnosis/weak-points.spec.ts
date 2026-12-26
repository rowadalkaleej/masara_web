import { openSectionPage as open, putSection } from './testing/open-section';
import { SectionDetails } from './data-access/section-models';
import { mona, quantityItem, ratingItem, readOnly, section, yesNoItem } from './testing/sections';

const MARK = 'diagnosis.sections.weakPoints.one';

describe('the proposed decisions of a signed section', () => {
  const by = { proposedBy: mona, proposedAt: '2026-03-09T08:00:00Z' };
  const signed: SectionDetails = {
    ...section,
    ...readOnly,
    state: 'Signed',
    signedBy: mona,
    signedAt: '2026-03-09T08:00:00Z',
    items: [
      {
        ...ratingItem,
        rating: 9,
        proposal: {
          decision: 'AddToIep',
          priority: null,
          note: null,
          isNoteInternal: false,
          ...by,
        },
      },
      { ...ratingItem, id: 'i7', nameAr: 'فوق الحد', rating: 8 },
      { ...ratingItem, id: 'i8', nameAr: 'بلا قرار', rating: 7, isWeakPoint: true },
      {
        ...quantityItem,
        value: 9.5,
        isWeakPoint: true,
        proposal: { decision: 'Monitor', priority: 2, note: null, isNoteInternal: false, ...by },
      },
      {
        ...yesNoItem,
        answer: 'No',
        isWeakPoint: true,
        proposal: {
          decision: 'NoAction',
          priority: 1,
          note: 'Seen at home',
          isNoteInternal: true,
          ...by,
        },
      },
    ],
  };
  const rows = (el: HTMLElement) => [
    ...el.querySelectorAll<HTMLElement>('app-section-proposals .proposal'),
  ];

  it('show by priority with who proposed them, the weak points first, then the strengths', async () => {
    const { el } = await open(signed);
    expect(rows(el).map((r) => r.querySelector('.name')!.textContent!.trim())).toEqual([
      'يلتفت لاسمه',
      'يركز',
      'بلا قرار',
      'يسمي الصور',
    ]);
    const [noAction, monitor, , strength] = rows(el).map((r) => r.textContent!);
    expect(noAction).toContain('diagnosis.sections.proposals.decisions.NoAction');
    expect(noAction).toContain(MARK);
    expect(noAction).toContain('منى');
    expect(noAction).toContain('09/03/2026');
    expect(noAction).toContain('Seen at home');
    expect(noAction).toContain('diagnosis.sections.note.internalTag');
    expect(monitor).toContain('diagnosis.sections.proposals.decisions.Monitor');
    expect(monitor).toContain('9.5');
    expect(strength).toContain('diagnosis.sections.proposals.decisions.AddToIep');
    expect(strength).toContain('diagnosis.sections.proposals.strength');
    expect(strength).not.toContain(MARK);
    expect(el.querySelector('app-section-proposals input')).toBeNull();
  });

  it('say that a weak point which appeared after the signing is for the Supervisor to decide', async () => {
    const { el } = await open(signed);
    const undecided = rows(el)[2].textContent!;
    expect(undecided).toContain('diagnosis.sections.proposals.none');
    expect(undecided).not.toContain('diagnosis.sections.proposals.decisions');
  });

  it('are not shown on a section that is not signed, also when it was returned', async () => {
    const { el } = await open({ ...signed, state: 'Returned' });
    expect(el.querySelector('app-section-proposals')).toBeNull();
  });
});

describe('the weak points of a section', () => {
  const answered = {
    ...section,
    items: [
      { ...ratingItem, rating: 6, isWeakPoint: true },
      { ...ratingItem, id: 'i7', rating: 7 },
      { ...quantityItem, value: 9.5, isWeakPoint: true },
      { ...yesNoItem, answer: 'No' as const, isWeakPoint: true },
    ],
  };
  const marked = (items: HTMLElement[]) => items.map((i) => i.textContent!.includes(MARK));

  it('are marked in words, for a reader', async () => {
    const { items } = await open({ ...answered, ...readOnly });
    // By skill area: the two ratings and the "no", then the quantity.
    expect(marked(items())).toEqual([true, false, true, true]);
  });

  it('are marked for whoever fills it as they were saved, and say so after a change', async () => {
    const { http, items, save, render } = await open(answered);
    const OF_LAST_SAVE = 'diagnosis.sections.checklists.ofLastSave';
    expect(marked(items())).toEqual([true, false, true, true]);
    expect(items()[0].textContent).not.toContain(OF_LAST_SAVE);
    items()[0].querySelectorAll<HTMLInputElement>('input[type=radio]')[8].click();
    await render();
    expect(items()[0].textContent).toContain(OF_LAST_SAVE);

    await save();
    const [first, ...others] = answered.items;
    http.expectOne(putSection).flush({
      ...answered,
      items: [{ ...first, rating: 8, isWeakPoint: false }, ...others],
      version: 5,
    });
    await render();
    expect(marked(items())).toEqual([false, false, true, true]);
    expect(items()[0].textContent).not.toContain(OF_LAST_SAVE);
  });

  it('are worked out against the line in force, which everyone sees', async () => {
    const { el } = await open({ ...answered, ...readOnly, weakPointLine: 5 });
    const line = el.querySelector('app-section-items .weak-point-line')!.textContent!;
    expect(line).toContain('diagnosis.weakPointLine.title');
    expect(line).toContain('5');
  });
});
