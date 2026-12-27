import { IepAccommodation, IepAccommodations } from './data-access/accommodation-models';
import { HistoryItem, Iep } from './data-access/models';
import {
  entry,
  longerTime,
  noAccommodations,
  offeredAccommodation,
  readOnly,
  sara,
  social,
  started,
  suggestedAccommodation as suggested,
} from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import { Opened, checkboxOf, dialog, dialogGone, typeIn } from './testing/page-actions';

const OFFER = `${IEP}/accommodations/offer`;
const ITEM = `${IEP}/accommodations/a1`;
const DUPLICATE = [
  { code: 'iep.accommodations.already_added' },
  { status: 409, statusText: 'Conflict' },
] as const;

const math = entry('sm', 'رياضيات', 'Math');
const arabic = entry('sa', 'لغتي', 'Arabic language');
const withAccommodations = (
  accommodations: Partial<IepAccommodations> = {},
  extra: Partial<Iep> = {},
): Iep => ({
  ...started,
  accommodations: { ...noAccommodations, ...accommodations },
  ...extra,
});
/** Someone on the care team, who is not a Supervisor. */
const teamMember = (iep: Iep): Iep => {
  const read = readOnly(iep);
  return { ...read, accommodations: { ...read.accommodations, canSuggest: true } };
};

const card = (p: Opened, kind: 'accommodations' | 'suggested' = 'accommodations') =>
  p.el.querySelector<HTMLElement>(`app-accommodations-part .${kind}`)!;
const items = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLElement>('app-accommodation-item'),
];
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const valueOf = (root: ParentNode, label: string) => {
  const dt = [...root.querySelectorAll('dt')].find((e) => e.textContent!.trim() === label);
  return dt?.nextElementSibling ? words(dt.nextElementSibling) : undefined;
};
const alertOf = (root: ParentNode) => root.querySelector('[role=alert]')?.textContent;
const someSubjects = (root: ParentNode) =>
  root.querySelector<HTMLElement>('input[type=radio][value=false]')!;

async function answerSubjects(p: Opened, subjects: object[] = [math, arabic]) {
  p.http.expectOne((r) => r.url === '/api/v1/education/subjects/lookup').flush(subjects);
  await p.render();
}
async function openOffer(iep: Iep) {
  const page = await openPlan(iep);
  await page.click(
    page.button(iep.canEdit ? 'iep.accommodations.add.open' : 'iep.accommodations.suggest.open'),
  );
  page.http.expectOne(OFFER).flush({
    accommodations: [
      offeredAccommodation('lt', 'Longer time', { isLinked: true }),
      offeredAccommodation('fs', 'Front seat', { type: 'ClassroomEnvironment' }),
    ],
    otherAges: [
      offeredAccommodation('ca', 'Calculator', { ageRanges: [entry('r2', 'ابتدائي', 'Primary')] }),
    ],
    otherAgesCount: 1,
  });
  await page.render();
  return page;
}
const fillIn = (p: Opened) => p.click(p.button('iep.accommodations.offer.fillIn', dialog()!));

afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

describe('the accommodations on the page of an IEP', () => {
  const seat: IepAccommodation = { ...suggested, id: 'a2', suggestion: null };

  it('are grouped by type, in the order of the types, with subjects and note', async () => {
    const page = await openPlan(withAccommodations({ items: [longerTime, seat] }));
    expect([...card(page).querySelectorAll('h3')].map(words)).toEqual([
      'iep.accommodations.types.ClassroomEnvironment',
      'iep.accommodations.types.Tests',
    ]);
    const [front, time] = items(card(page));
    expect(front.textContent).toContain('Front seat');
    expect(valueOf(front, 'iep.accommodations.subjects')).toBe('Math');
    expect(valueOf(front, 'iep.accommodations.note')).toBe('Near the board');
    expect(valueOf(time, 'iep.accommodations.subjects')).toBe('iep.accommodations.allSubjects');
    expect(valueOf(time, 'iep.accommodations.note')).toBeUndefined();
  });

  it('are read without a button by who may not change them', async () => {
    const page = await openPlan(
      readOnly(withAccommodations({ items: [longerTime], suggested: [suggested] })),
    );
    const part = page.el.querySelector('app-accommodations-part')!;
    expect(items(part)).toHaveLength(2);
    expect(part.querySelectorAll('button')).toHaveLength(0);
  });

  it('keep a note in the other language beside its label, as the services do with their texts', async () => {
    const page = await openPlan({
      ...withAccommodations({ items: [seat] }),
      services: { ...started.services, supportServices: [{ ...social, outsideCentre: 'Hope' }] },
    });
    for (const text of ['Near the board', 'Joins in play', 'A meeting every week', 'Hope']) {
      const own = [...page.el.querySelectorAll('dd bdi')].find((e) => words(e) === text);
      expect(own, text).toBeDefined();
      // A direction on the whole value would send it to the far side.
      expect(own!.closest('[dir=auto]')).toBeNull();
    }
  });
});

describe('adding accommodations from the offer', () => {
  it('takes several, one for all subjects and one for a chosen one', async () => {
    const page = await openOffer(withAccommodations());
    const [first, second] = dialog()!.querySelectorAll('.offered');
    expect(first.textContent).toContain('iep.accommodations.offer.linked');
    expect(first.textContent).toContain('iep.accommodations.types.Tests');
    expect(second.textContent).not.toContain('iep.accommodations.offer.linked');
    await page.click(checkboxOf(dialog()!, 'Longer time'));
    await page.click(checkboxOf(dialog()!, 'Front seat'));
    await fillIn(page);
    expect(document.activeElement!.textContent).toContain('Longer time');
    await page.click(page.button('iep.accommodations.add.send', dialog()!));
    const one = page.http.expectOne(`${IEP}/accommodations`);
    expect(one.request.headers.get('If-Match')).toBe('"6"');
    expect(one.request.body).toEqual({
      accommodationId: 'lt',
      forAllSubjects: true,
      subjectIds: [],
      note: null,
    });
    one.flush(withAccommodations({ items: [longerTime] }, { version: 7 }));
    await page.render();

    expect(document.activeElement!.textContent).toContain('Front seat');
    await page.click(someSubjects(dialog()!));
    await answerSubjects(page);
    // Some subjects have to be at least one.
    await page.click(page.button('iep.accommodations.add.send', dialog()!));
    page.http.expectNone(`${IEP}/accommodations`);
    expect(alertOf(dialog()!)).toContain('iep.accommodations.subjectNeeded');
    await page.click(checkboxOf(dialog()!, 'Math'));
    await typeIn(page, 'note-new', ' Near the board ');
    await page.click(page.button('iep.accommodations.add.send', dialog()!));
    const two = page.http.expectOne(`${IEP}/accommodations`);
    expect(two.request.headers.get('If-Match')).toBe('"7"');
    expect(two.request.body).toEqual({
      accommodationId: 'fs',
      forAllSubjects: false,
      subjectIds: ['sm'],
      note: 'Near the board',
    });
    two.flush(withAccommodations({ items: [longerTime] }, { version: 8 }));
    await page.render();
    await dialogGone(page);
  });

  it('does not offer one again that the IEP has', async () => {
    await openOffer(withAccommodations({ items: [longerTime] }));
    expect(checkboxOf(dialog()!, 'Longer time').disabled).toBe(true);
    expect(checkboxOf(dialog()!, 'Front seat').disabled).toBe(false);
    expect(dialog()!.querySelector('.offered')!.textContent).toContain(
      'iep.accommodations.offer.onTheIep',
    );
  });

  it('shows those of other ages on demand', async () => {
    const page = await openOffer(withAccommodations());
    expect(dialog()!.textContent).not.toContain('Calculator');
    await page.click(dialog()!.querySelector<HTMLElement>('mat-slide-toggle button'));
    expect(checkboxOf(dialog()!, 'Calculator').disabled).toBe(false);
  });

  it('says that a list of subjects could not be loaded, and reads it again', async () => {
    const page = await openOffer(withAccommodations());
    await page.click(checkboxOf(dialog()!, 'Longer time'));
    await fillIn(page);
    await page.click(someSubjects(dialog()!));
    page.http
      .expectOne((r) => r.url === '/api/v1/education/subjects/lookup')
      .flush(null, { status: 500, statusText: 'Error' });
    await page.render();
    await page.click(page.button('common.retry', dialog()!));
    await answerSubjects(page);
    expect(checkboxOf(dialog()!, 'Math')).toBeDefined();
  });

  it('asks before the page is left with something ticked', async () => {
    const page = await openOffer(withAccommodations());
    page.confirms.answer = false;
    await page.click(checkboxOf(dialog()!, 'Longer time'));
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });
});

describe('an accommodation of the IEP', () => {
  const both: IepAccommodation = {
    ...longerTime,
    forAllSubjects: false,
    subjects: [entry('old', 'خط', 'Handwriting'), math],
    note: 'Half more',
  };

  it('is edited, and keeps a subject that is no longer active', async () => {
    const page = await openPlan(withAccommodations({ items: [both] }));
    await page.click(page.button('iep.edit', card(page)));
    await answerSubjects(page);
    expect(checkboxOf(card(page), 'Handwriting').checked).toBe(true);
    expect(checkboxOf(card(page), 'Arabic language').checked).toBe(false);
    await page.click(checkboxOf(card(page), 'Math'));
    await page.click(checkboxOf(card(page), 'Arabic language'));
    await page.click(page.button('common.save', card(page)));
    const put = page.http.expectOne(ITEM);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      forAllSubjects: false,
      subjectIds: ['old', 'sa'],
      note: 'Half more',
    });
    put.flush(withAccommodations({ items: [longerTime] }, { version: 7 }));
    await page.render();
    expect(card(page).querySelector('form')).toBeNull();
    expect(document.activeElement!.textContent).toContain('Longer time');
  });

  it('keeps what was typed when somebody else was faster', async () => {
    const page = await openPlan(withAccommodations({ items: [longerTime] }));
    await page.click(page.button('iep.edit', card(page)));
    await typeIn(page, 'note-a1', 'Half more');
    await page.click(page.button('common.save', card(page)));
    page.http.expectOne(ITEM).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush(withAccommodations({ items: [longerTime] }, { version: 9 }));
    await page.render();
    expect(alertOf(card(page))).toContain('iep.errors.conflict');
    await page.click(page.button('common.save', card(page)));
    const again = page.http.expectOne(ITEM);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toMatchObject({ note: 'Half more' });
  });

  it('refuses a note that is too long', async () => {
    const page = await openPlan(withAccommodations({ items: [longerTime] }));
    await page.click(page.button('iep.edit', card(page)));
    await typeIn(page, 'note-a1', 'x'.repeat(501));
    await page.click(page.button('common.save', card(page)));
    page.http.expectNone(ITEM);
    expect(card(page).textContent).toContain('validation.max_length');
  });

  it('asks before the page is left with a change that is not saved', async () => {
    const page = await openPlan(withAccommodations({ items: [longerTime] }));
    await page.click(page.button('iep.edit', card(page)));
    await typeIn(page, 'note-a1', 'Half more');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });

  it('is removed after a question', async () => {
    const page = await openPlan(withAccommodations({ items: [longerTime] }));
    page.confirms.answer = false;
    await page.click(page.button('common.remove', card(page)));
    page.http.expectNone(ITEM);
    expect(page.asked[0]).toMatchObject({ params: { name: 'Longer time' }, danger: true });
    page.confirms.answer = true;
    await page.click(page.button('common.remove', card(page)));
    const gone = page.http.expectOne(ITEM);
    expect(gone.request.method).toBe('DELETE');
    gone.flush(withAccommodations({}, { version: 7 }));
    await page.render();
    expect(card(page).textContent).toContain('iep.accommodations.empty');
    // The button is gone, so the focus goes to the title.
    expect(document.activeElement!.textContent).toContain('iep.accommodations.title');
  });
});

describe('a suggested accommodation', () => {
  it('is sent by a care team member, who adds nothing', async () => {
    const page = await openOffer(teamMember(withAccommodations()));
    expect(page.button('iep.accommodations.add.open')).toBeUndefined();
    await page.click(checkboxOf(dialog()!, 'Front seat'));
    await fillIn(page);
    await page.click(page.button('iep.accommodations.suggest.send', dialog()!));
    const post = page.http.expectOne(`${IEP}/suggestions/accommodations`);
    expect(post.request.body).toMatchObject({ accommodationId: 'fs', forAllSubjects: true });
    post.flush(teamMember(withAccommodations({ suggested: [suggested] }, { version: 7 })));
    await page.render();
    await dialogGone(page);
    expect(items(card(page, 'suggested'))).toHaveLength(1);
    expect(items(card(page))).toHaveLength(0);
  });

  it('is not offered to a Supervisor, who adds one instead', async () => {
    const page = await openPlan(withAccommodations());
    expect(page.button('iep.accommodations.suggest.open')).toBeUndefined();
    expect(card(page, 'suggested')).toBeNull();
  });

  it('stands apart, and becomes part of the IEP when a Supervisor approves it', async () => {
    const page = await openPlan(withAccommodations({ suggested: [suggested] }));
    const [waiting] = items(card(page, 'suggested'));
    expect(waiting.textContent).toContain('iep.accommodations.suggestions.states.Waiting');
    expect(valueOf(waiting, 'iep.accommodations.suggestions.by')).toBe('Mona · 12/03/2026');
    expect(items(card(page))).toHaveLength(0);
    await page.click(page.button('iep.accommodations.suggestions.approve'));
    const post = page.http.expectOne(`${IEP}/suggestions/z2/approve`);
    const approved: IepAccommodation = {
      ...suggested,
      suggestion: { ...suggested.suggestion!, status: 'Approved', decidedBy: sara },
    };
    post.flush(withAccommodations({ items: [approved] }, { version: 7 }));
    await page.render();
    expect(items(card(page))).toHaveLength(1);
    expect(card(page, 'suggested')).toBeNull();
  });

  it('is rejected with a reason', async () => {
    const page = await openPlan(withAccommodations({ suggested: [suggested] }));
    await page.click(page.button('iep.services.actions.reject.open', card(page, 'suggested')));
    expect(document.activeElement!.id).toBe('reason-a9');
    await typeIn(page, 'reason-a9', 'He sits there already');
    await page.click(page.button('iep.services.actions.reject.send'));
    const post = page.http.expectOne(`${IEP}/suggestions/z2/reject`);
    expect(post.request.body).toEqual({ reason: 'He sits there already' });
    const rejected: IepAccommodation = {
      ...suggested,
      suggestion: {
        ...suggested.suggestion!,
        status: 'Rejected',
        decidedBy: sara,
        decidedAt: '2026-03-13T08:00:00Z',
        reason: 'He sits there already',
      },
    };
    post.flush(withAccommodations({ suggested: [rejected] }, { version: 7 }));
    await page.render();
    const [no] = items(card(page, 'suggested'));
    expect(no.textContent).toContain('He sits there already');
    expect(no.querySelectorAll('button')).toHaveLength(0);
    expect(document.activeElement!.textContent).toContain('Front seat');
  });

  it('says what to do when the IEP has the accommodation already', async () => {
    const page = await openPlan(withAccommodations({ suggested: [suggested] }));
    await page.click(page.button('iep.accommodations.suggestions.approve'));
    page.http.expectOne(`${IEP}/suggestions/z2/approve`).flush(...DUPLICATE);
    await page.render();
    const added: IepAccommodation = { ...suggested, id: 'a3', suggestion: null };
    page.http
      .expectOne(IEP)
      .flush(withAccommodations({ items: [added], suggested: [suggested] }, { version: 9 }));
    await page.render();
    const [waiting] = items(card(page, 'suggested'));
    expect(alertOf(waiting)).toContain('iep.accommodations.suggestions.alreadyAdded');
    // It goes on waiting, and can be rejected.
    expect(page.button('iep.services.actions.reject.open', waiting)).toBeDefined();
  });

  it('says once, beside the suggestion, that another Supervisor decided first', async () => {
    const page = await openPlan(withAccommodations({ suggested: [suggested] }));
    await page.click(page.button('iep.services.actions.reject.open'));
    await page.click(page.button('iep.services.actions.reject.send'));
    page.http
      .expectOne(`${IEP}/suggestions/z2/reject`)
      .flush({ code: 'iep.suggestions.decided' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    const rejected: IepAccommodation = {
      ...suggested,
      suggestion: { ...suggested.suggestion!, status: 'Rejected', decidedBy: sara },
    };
    page.http.expectOne(IEP).flush(withAccommodations({ suggested: [rejected] }, { version: 9 }));
    await page.render();
    expect(page.el.querySelectorAll('[role=alert]')).toHaveLength(1);
    expect(alertOf(items(card(page, 'suggested'))[0])).toContain('iep.errors.suggestions.decided');
  });
});

describe('the history of the accommodations', () => {
  const names = (en: string) => ({ value: null, ar: en, en });
  const of = names('Longer time');
  const line = (kind: HistoryItem['kind'], changes: HistoryItem['changes']): HistoryItem => ({
    id: kind,
    kind,
    by: sara,
    at: '2026-03-12T08:00:00Z',
    changes,
  });

  it('names the subjects, and tells all subjects in words only where they changed', async () => {
    const page = await openPlan(started, [
      line('AccommodationAdded', [
        { field: 'subjects', before: null, after: names('Math\nScience'), of },
      ]),
      line('AccommodationChanged', [{ field: 'subjects', before: null, after: names('Math'), of }]),
    ]);
    const [added, changed] = [...page.el.querySelectorAll('app-history-card ol > li')].map(words);
    expect(added).toContain('iep.history.fields.subjects · Longer time: Math and Science');
    expect(changed).toContain('iep.history.fields.subjects · Longer time: iep.history.change');
  });
});
