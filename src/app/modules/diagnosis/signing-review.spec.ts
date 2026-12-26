import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { Proposal, SectionDetails } from './data-access/section-models';
import { SECTION, openSectionPage, putSection } from './testing/open-section';
import {
  mona,
  quantityItem,
  ratingItem,
  readOnly,
  section,
  type,
  withChecklist,
  yesNoItem,
} from './testing/sections';

const SIGN = `${SECTION}/sign`;
const conflict = { status: 409, statusText: 'Conflict' };

/** Two weak points, a strength, and one item each that is not assessed, above the student's age and unanswered. */
const answered: SectionDetails = {
  ...section,
  items: [
    { ...ratingItem, rating: 6, isWeakPoint: true },
    { ...quantityItem, value: 9.5, isWeakPoint: true },
    { ...yesNoItem, answer: 'Yes' },
    { ...yesNoItem, id: 'i4', nameAr: 'لم يقيم', answer: 'NotAssessed', note: 'Was ill' },
    { ...yesNoItem, id: 'i5', nameAr: 'فوق العمر', answer: 'No', isAboveAge: true },
    { ...ratingItem, id: 'i6', nameAr: 'بلا إجابة', rating: null },
  ],
};

const [, first, , third] = withChecklist.items;
/** Two weak points of a checklist, in the other order than the proposals, and one that no checklist brought. */
const fromChecklist: SectionDetails = {
  ...withChecklist,
  items: [
    { ...ratingItem, rating: 2, isWeakPoint: true },
    { ...first, answer: 'No', isWeakPoint: true },
    { ...third, answer: 'No', isWeakPoint: true },
  ],
  defaultProposals: [
    { itemId: 'c3', decision: 'AddToIep', priority: 1 },
    { itemId: 'c1', decision: 'Monitor', priority: 2 },
  ],
};

const proposed: Proposal = {
  decision: 'NoAction',
  priority: 9,
  note: 'Seen at home',
  isNoteInternal: true,
  proposedBy: mona,
  proposedAt: '2026-03-09T08:00:00Z',
};

/** The decisions a weak point can get, by the last part of their translation key. */
const choices = (row: HTMLElement) =>
  [...row.querySelectorAll<HTMLInputElement>('input[type=radio]')].map((input) => ({
    input,
    text: input.parentElement!.textContent!.trim().split('.').at(-1),
  }));

async function open(answer: SectionDetails = answered) {
  const opened = await openSectionPage(answer);
  const { button, render } = opened;
  const dialog = () => document.querySelector<HTMLElement>('app-sign-section-dialog');
  const rows = (kind: string) => [...dialog()!.querySelectorAll<HTMLElement>(`.${kind}`)];
  const review = async () => {
    button('diagnosis.sections.sign.action')!.click();
    await render();
  };
  await review();
  return {
    ...opened,
    dialog,
    review,
    weakPoints: () => rows('weak-point'),
    strengths: () => rows('strength'),
    decide: async (row: HTMLElement, decision: string) => {
      choices(row)
        .find((c) => c.text === decision)!
        .input.click();
      await render();
    },
    prioritize: async (row: HTMLElement, priority: string) => {
      type(row.querySelector<HTMLInputElement>('input[type=number]')!, priority);
      await render();
    },
    sign: async () => {
      // A dialog takes the focus when its opening ends, so what happens before that could lose it again.
      await vi.waitFor(() =>
        expect(dialog()!.closest('mat-dialog-container')!.contains(document.activeElement)).toBe(
          true,
        ),
      );
      button('diagnosis.sections.sign.action', dialog()!)!.click();
      await render();
    },
  };
}

const names = (rows: HTMLElement[]) =>
  rows.map((r) => r.querySelector('.name')!.textContent!.trim());
const decided = (row: HTMLElement) => choices(row).find((c) => c.input.checked)?.text;
const priorityOf = (row: HTMLElement) =>
  row.querySelector<HTMLInputElement>('input[type=number]')!.value;

describe('the review of a section before it is signed', () => {
  it('sends one proposed decision for each weak point, with its priority and its note', async () => {
    const { http, button, weakPoints, decide, prioritize, sign, render } = await open();
    expect(names(weakPoints())).toEqual(['يسمي الصور', 'يركز']);
    expect(weakPoints()[0].textContent).toContain('6');
    expect(weakPoints()[1].textContent).toContain('9.5');
    expect(weakPoints()[1].textContent).toContain('15');

    await decide(weakPoints()[0], 'AddToIep');
    await prioritize(weakPoints()[0], '1');
    await decide(weakPoints()[1], 'NoAction');
    await prioritize(weakPoints()[1], '2');
    button('diagnosis.sections.note.add', weakPoints()[1])!.click();
    await render();
    type(weakPoints()[1].querySelector('textarea')!, ' Better in the morning ');
    weakPoints()[1].querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await sign();
    const { request } = http.expectOne(SIGN);
    expect(request.headers.get('If-Match')).toBe('"4"');
    expect(request.body).toEqual({
      proposals: [
        {
          itemId: 'i1',
          decision: 'AddToIep',
          priority: 1,
          note: null,
          isNoteInternal: false,
        },
        {
          itemId: 'i2',
          decision: 'NoAction',
          priority: 2,
          note: 'Better in the morning',
          isNoteInternal: true,
        },
      ],
    });
  });

  it('shows the earlier result of an item that was measured differently then, and of no other', async () => {
    const T = 'diagnosis.sections.items';
    const { unit, target, direction } = quantityItem;
    const earlier = {
      type: 'Quantity' as const,
      unit,
      target,
      direction,
      rating: null,
      value: 12,
      answer: null,
      isWeakPoint: true,
      date: '2026-03-12',
    };
    const words = { ar: 'كلمة', en: 'words' };
    const { weakPoints, strengths } = await open({
      ...section,
      items: [
        { ...quantityItem, value: 9, isWeakPoint: true, earlier },
        {
          ...quantityItem,
          id: 'i7',
          value: 9,
          isWeakPoint: true,
          earlier: { ...earlier, value: 19, unit: words, target: 20 },
        },
        { ...quantityItem, id: 'i8', value: 16, earlier: { ...earlier, target: 10 } },
      ],
    });
    const lines = [...weakPoints(), ...strengths()].map((row) =>
      row.querySelector('.earlier')?.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(lines).toEqual([
      undefined,
      `${T}.earlier (12/03/2026): 19 ${T}.of 20 كلمة · ${T}.earlierWeakPoint`,
      `${T}.earlier (12/03/2026): 12 ${T}.of 10 دقائق · ${T}.earlierWeakPoint`,
    ]);
  });

  it('shows an earlier rating in the wording that the scale had then', async () => {
    const earlier = {
      type: 'Rating' as const,
      unit: null,
      target: null,
      direction: null,
      rating: 4,
      value: null,
      answer: null,
      isWeakPoint: true,
      date: '2026-03-12',
    };
    const { weakPoints, strengths } = await open({
      ...section,
      earlierRatingMeanings: [{ from: 1, to: 5, nameAr: 'بمساعدة', nameEn: 'With help' }],
      items: [
        { ...quantityItem, value: 9, isWeakPoint: true, earlier },
        { ...quantityItem, id: 'i7', value: 16, earlier },
      ],
    });
    for (const row of [...weakPoints(), ...strengths()]) {
      expect(row.querySelector('.earlier')!.textContent).toContain('بمساعدة');
    }
  });

  it('signs nothing while a weak point has no decision, and leads to it', async () => {
    const { http, dialog, weakPoints, decide, prioritize, sign } = await open();
    await decide(weakPoints()[0], 'Monitor');
    await prioritize(weakPoints()[0], '1');
    await prioritize(weakPoints()[1], '2');
    await sign();
    http.expectNone(SIGN);
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.sections.weak_points_undecided',
    );
    expect(weakPoints()[0].textContent).not.toContain('diagnosis.sections.sign.noDecision');
    expect(weakPoints()[1].textContent).toContain('diagnosis.sections.sign.noDecision');
    expect(weakPoints()[1].contains(document.activeElement)).toBe(true);

    await decide(weakPoints()[1], 'Monitor');
    await sign();
    http.expectOne(SIGN);
  });

  // An error that comes while the mouse is down moves the row under it, and the click is lost.
  it('does not ask for a decision while the user goes to another weak point', async () => {
    const { weakPoints, render } = await open();
    const [first, second] = weakPoints().map((row) => row.querySelector('input')!);
    first.focus();
    second.focus();
    await render();
    expect(weakPoints()[0].textContent).not.toContain('diagnosis.sections.sign.noDecision');
  });

  it.each([
    ['', 'validation.required'],
    ['0', 'validation.out_of_range'],
    ['1000', 'validation.out_of_range'],
    ['1.5', 'validation.integer'],
  ])('signs nothing with the priority "%s" on a weak point', async (priority, message) => {
    const { http, weakPoints, decide, prioritize, sign } = await open({
      ...section,
      items: [answered.items[0]],
    });
    await decide(weakPoints()[0], 'AddToIep');
    await prioritize(weakPoints()[0], priority);
    await sign();
    http.expectNone(SIGN);
    expect(weakPoints()[0].textContent).toContain(message);
  });

  it('starts from the proposals of a checklist, in their order, before the other weak points', async () => {
    const { weakPoints } = await open(fromChecklist);
    expect(names(weakPoints())).toEqual(['بند 3', 'بند 1', 'يسمي الصور']);
    expect(weakPoints().map(decided)).toEqual(['AddToIep', 'Monitor', undefined]);
    expect(weakPoints().map(priorityOf)).toEqual(['1', '2', '']);
  });

  it('sends the changed value of a pre-filled proposal', async () => {
    const { http, weakPoints, decide, prioritize, sign } = await open({
      ...fromChecklist,
      items: fromChecklist.items.slice(1),
    });
    await decide(weakPoints()[0], 'NoAction');
    await prioritize(weakPoints()[0], '5');
    await sign();
    expect(http.expectOne(SIGN).request.body.proposals).toMatchObject([
      { itemId: 'c3', decision: 'NoAction', priority: 5 },
      { itemId: 'c1', decision: 'Monitor', priority: 2 },
    ]);
  });

  it('keeps what was proposed at an earlier signing, after a return', async () => {
    const { http, weakPoints, strengths, sign } = await open({
      ...fromChecklist,
      state: 'Returned',
      items: [
        { ...ratingItem, rating: 9, proposal: { ...proposed, decision: 'AddToIep', note: null } },
        ...fromChecklist.items.slice(1, 2),
        { ...fromChecklist.items[2], proposal: proposed },
      ],
    });
    expect(weakPoints().map(decided)).toEqual(['NoAction', 'Monitor']);
    expect(weakPoints().map(priorityOf)).toEqual(['9', '2']);
    expect(weakPoints()[0].querySelector('textarea')!.value).toBe('Seen at home');
    expect(strengths()[0].querySelector<HTMLInputElement>('input[type=checkbox]')!.checked).toBe(
      true,
    );
    await sign();
    expect(http.expectOne(SIGN).request.body.proposals).toMatchObject([
      { itemId: 'c3', decision: 'NoAction', priority: 9, isNoteInternal: true },
      { itemId: 'c1', decision: 'Monitor', priority: 2 },
      { itemId: 'i1', decision: 'AddToIep', priority: 9 },
    ]);
  });

  it('offers every strength for the IEP, and no item that is neither a strength nor a weak point', async () => {
    const { http, strengths, prioritize, render, sign } = await open({
      ...answered,
      items: answered.items.slice(2),
    });
    expect(names(strengths())).toEqual(['يلتفت لاسمه']);
    const [strength] = strengths();
    expect(strength.querySelector('input[type=radio], input[type=number]')).toBeNull();
    strength.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await render();
    await prioritize(strength, '1000');
    await sign();
    http.expectNone(SIGN);
    // Its priority is optional.
    await prioritize(strength, '');
    await sign();
    expect(http.expectOne(SIGN).request.body).toEqual({
      proposals: [
        { itemId: 'i3', decision: 'AddToIep', priority: null, note: null, isNoteInternal: false },
      ],
    });
  });

  it('proposes no strength that was taken back', async () => {
    const { http, strengths, prioritize, render, sign } = await open({
      ...answered,
      items: answered.items.slice(2),
    });
    const box = () => strengths()[0].querySelector<HTMLInputElement>('input[type=checkbox]')!;
    box().click();
    await render();
    await prioritize(strengths()[0], '1000');
    box().click();
    await render();
    await sign();
    expect(http.expectOne(SIGN).request.body).toEqual({ proposals: [] });
  });

  it('says when the section has no weak point', async () => {
    const { dialog } = await open(section);
    expect(dialog()!.textContent).toContain('diagnosis.sections.sign.noWeakPoints');
  });
});

describe('decisions that were chosen and not signed', () => {
  async function openDecided() {
    const opened = await open();
    const { weakPoints, decide, prioritize } = opened;
    for (const [n, row] of weakPoints().entries()) {
      await decide(row, 'Monitor');
      await prioritize(row, `${n + 1}`);
    }
    return opened;
  }

  it('are kept when the review is closed, and leaving the page asks first', async () => {
    const { button, dialog, render, review, weakPoints, asked, confirms } = await openDecided();
    button('common.cancel', dialog()!)!.click();
    await vi.waitFor(async () => {
      await render();
      expect(dialog()).toBeNull();
    });
    confirms.answer = false;
    await TestBed.inject(Router).navigateByUrl('/diagnosis/my-students');
    expect(asked[0].titleKey).toBe('common.unsavedTitle');

    await review();
    expect(weakPoints().map(decided)).toEqual(['Monitor', 'Monitor']);
    expect(weakPoints().map(priorityOf)).toEqual(['1', '2']);
  });

  it('are kept when the section changed meanwhile, also when an item became a weak point', async () => {
    const { http, alert, readAgain, review, sign, weakPoints } = await openDecided();
    await sign();
    http.expectOne(SIGN).flush({ code: 'common.concurrency_conflict' }, conflict);
    const [rating, quantity, yesNo, ...others] = answered.items;
    await readAgain({
      ...answered,
      items: [rating, quantity, { ...yesNo, answer: 'No', isWeakPoint: true }, ...others],
      version: 9,
    });
    expect(alert()).toContain('diagnosis.sections.sign.conflict');
    await review();
    expect(weakPoints().map(decided)).toEqual(['Monitor', 'Monitor', undefined]);
  });

  it('are asked for again when the line rose meanwhile', async () => {
    const { http, alert, readAgain, sign } = await openDecided();
    await sign();
    http
      .expectOne(SIGN)
      .flush(
        { code: 'diagnosis.sections.weak_points_undecided' },
        { status: 400, statusText: 'Bad Request' },
      );
    await readAgain({ ...answered, weakPointLine: 9 });
    expect(alert()).toContain('diagnosis.errors.sections.weak_points_undecided');
  });

  it('stay in the review when the API refuses a field, which says why', async () => {
    const { http, render, sign, weakPoints } = await openDecided();
    await sign();
    http.expectOne(SIGN).flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'proposals[1].priority', code: 'validation.out_of_range' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await render();
    expect(weakPoints()[0].textContent).not.toContain('validation.out_of_range');
    expect(weakPoints()[1].textContent).toContain('validation.out_of_range');
    // What the API refused does not stand in the way of the next try.
    await sign();
    http.expectOne(SIGN);
  });

  it('ask nothing any more once the section is signed', async () => {
    const { http, el, render, sign, asked } = await openDecided();
    await sign();
    http.expectOne(SIGN).flush({ ...answered, ...readOnly, state: 'Signed', version: 5 });
    await vi.waitFor(async () => {
      await render();
      expect(el.textContent).toContain('diagnosis.sections.states.Signed');
    });
    await TestBed.inject(Router).navigateByUrl('/diagnosis/my-students');
    expect(asked).toEqual([]);
  });

  it('follow an answer that was corrected before signing', async () => {
    const { http, button, dialog, items, render, review, weakPoints, strengths } =
      await openDecided();
    button('common.cancel', dialog()!)!.click();
    await vi.waitFor(async () => {
      await render();
      expect(dialog()).toBeNull();
    });
    items()[0].querySelectorAll<HTMLInputElement>('input[type=radio]')[9].click();
    await review();
    const [rating, ...others] = answered.items;
    http.expectOne(putSection).flush({
      ...answered,
      items: [{ ...rating, rating: 9, isWeakPoint: false }, ...others],
      version: 5,
    });
    await render();
    expect(names(weakPoints())).toEqual(['يركز']);
    expect(weakPoints().map(decided)).toEqual(['Monitor']);
    // A strength is added to the IEP only when somebody says so.
    expect(strengths()[0].querySelector<HTMLInputElement>('input[type=checkbox]')!.checked).toBe(
      false,
    );
  });
});
