import { HistoryChange, HistoryItem, Iep } from './data-access/models';
import { IepReview } from './data-access/review-models';
import {
  activated,
  completed,
  entry,
  mona,
  readOnly,
  review,
  sara,
  started,
  timetable,
} from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import { Opened, dialog, typeIn } from './testing/page-actions';

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const valueOf = (root: ParentNode, label: string) =>
  words(
    [...root.querySelectorAll('dt')].find((dt) => words(dt) === label)?.nextElementSibling ?? null,
  );
const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-reviews-card')!;
const items = (p: Opened) => [...card(p).querySelectorAll<HTMLElement>('app-review-item')];
const isOpen = (item: HTMLElement) => item.querySelector('details')!.open;
const radio = (root: ParentNode, goal: number, decision: string) => {
  const group = root.querySelectorAll('mat-radio-group')[goal];
  return [...group.querySelectorAll('mat-radio-button')]
    .find((r) => words(r) === `iep.reviews.decisions.${decision}`)!
    .querySelector('input')!;
};
const chosen = (root: ParentNode) =>
  [...root.querySelectorAll('mat-radio-group')].map(
    (g) => words(g.querySelector('.mat-mdc-radio-checked')) ?? null,
  );

const REVIEWS = `${IEP}/reviews`;
const withReviews = (...reviews: IepReview[]): Iep => ({
  ...activated,
  reviews: { items: reviews, canRecord: true },
});
const earlier: IepReview = {
  ...review,
  id: 'r0',
  reviewedOn: '2026-03-15',
  recommendations: 'Shorter tasks',
  views: [],
};
/** For Mona, who is on the care team. */
const asMona = (change: Partial<IepReview>): Iep => {
  const read = readOnly(withReviews(review));
  return {
    ...read,
    reviews: { items: [{ ...read.reviews.items[0], ...change }], canRecord: false },
  };
};

describe('the reviews of an IEP', () => {
  it('are not there on a Draft', async () => {
    const page = await openPlan(started);
    expect(card(page)).toBeNull();
  });

  it('are optional: who can record one sees how, and no other reader sees anything', async () => {
    const page = await openPlan(activated);
    expect(words(card(page))).toBe('iep.reviews.title iep.reviews.record iep.reviews.optional');
    expect(card(page).querySelector('app-tag, [role=alert]')).toBeNull();
  });

  it('are not there for a reader while there is none', async () => {
    const page = await openPlan(readOnly(activated));
    expect(card(page)).toBeNull();
  });

  it('say everything to every reader, with the latest open and the earlier ones folded', async () => {
    const latest = { ...review, correctedBy: mona, correctedAt: '2026-04-22T08:00:00Z' };
    const page = await openPlan(readOnly(withReviews(latest, earlier)));
    const [first, second] = items(page);
    expect(items(page).map(isOpen)).toEqual([true, false]);
    expect(words(second.querySelector('summary'))).toBe('15/03/2026 · Sara');
    expect(valueOf(first, 'Academic - Arabic language')).toBe('iep.reviews.decisions.Continue');
    expect(valueOf(first, 'Communication')).toBe('iep.reviews.decisions.Stop');
    expect(valueOf(first, 'iep.reviews.recommendations')).toBe('More reading at home');
    expect(valueOf(first, 'iep.reviews.recordedBy')).toBe('Sara · 20/04/2026');
    expect(valueOf(first, 'iep.reviews.correctedBy')).toBe('Mona · 22/04/2026');
    expect(words(first.querySelector('app-review-views'))).toContain('She asks for help now');
    // There is no file, and nobody here can attach one.
    expect(card(page).querySelector('app-attached-file, button')).toBeNull();
  });

  it('stay to read on an IEP that ended, and nothing changes them', async () => {
    const { items: read } = readOnly(withReviews(review)).reviews;
    const page = await openPlan({ ...completed, reviews: { items: read, canRecord: false } });
    expect(words(card(page))).toContain('More reading at home');
    expect(card(page).querySelector('button, form')).toBeNull();
  });
});

describe('recording a review', () => {
  async function record(iep: Iep = activated) {
    const page = await openPlan(iep);
    await page.click(page.button('iep.reviews.record', card(page)));
    return page;
  }
  const save = (p: Opened) => p.click(p.button('common.save', card(p)));

  it('asks for a decision for each goal, with none chosen beforehand, and starts on today', async () => {
    const page = await record();
    const day = card(page).querySelector<HTMLInputElement>('#reviewed-on-new')!;
    expect(day.value).toBe(day.max.split('-').reverse().join('/'));
    expect(document.activeElement).toBe(day);
    expect(chosen(card(page))).toEqual([null, null]);
    expect(card(page).textContent).toContain('iep.reviews.decisionHint');

    await page.click(radio(card(page), 0, 'Change'));
    await save(page);
    page.http.expectNone(REVIEWS);
    // Of the second goal, and of the recommendations.
    expect(card(page).querySelectorAll('.goal .error')).toHaveLength(1);

    await page.click(radio(card(page), 1, 'Stop'));
    await typeIn(page, 'recommendations-new', ' More reading at home ');
    await typeIn(page, 'reviewed-on-new', '2999-01-01');
    await save(page);
    page.http.expectNone(REVIEWS);
    expect(card(page).textContent).toContain('iep.errors.reviews.in_future');
    await typeIn(page, 'reviewed-on-new', '2026-04-20');
    await save(page);
    const post = page.http.expectOne(REVIEWS);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('If-Match')).toBe('"7"');
    expect(post.request.body).toEqual({
      reviewedOn: '2026-04-20',
      decisions: [
        { goalId: 'g1', decision: 'Change' },
        { goalId: 'g2', decision: 'Stop' },
      ],
      recommendations: 'More reading at home',
    });
    post.flush({ ...withReviews(review), version: 8 });
    await page.render();
    expect(card(page).querySelector('app-review-form')).toBeNull();
    expect(document.activeElement!.id).toBe('reviews-title');
    // The file comes next.
    expect(isOpen(items(page)[0])).toBe(true);
    expect(page.button('iep.reviews.file.attach', card(page))).toBeDefined();
  });

  it('asks for the goal that somebody added meanwhile, and keeps what was typed', async () => {
    const page = await record();
    await page.click(radio(card(page), 0, 'Change'));
    await page.click(radio(card(page), 1, 'Continue'));
    await typeIn(page, 'recommendations-new', 'More reading');
    await save(page);
    page.http
      .expectOne(REVIEWS)
      .flush(
        { code: 'iep.reviews.decision_per_goal', goalIds: ['g1', 'g2', 'g3'] },
        { status: 400, statusText: 'Bad Request' },
      );
    await page.render();
    const added = {
      ...activated.skillServices[0],
      id: 'g3',
      domain: entry('mot', 'الحركة', 'Motor'),
    };
    page.http.expectOne(IEP).flush({
      ...activated,
      skillServices: [...activated.skillServices, added],
      version: 8,
    });
    await page.render();
    expect(words(card(page).querySelector('[role=alert]'))).toBe(
      'iep.errors.reviews.decision_per_goal',
    );
    expect(chosen(card(page))).toEqual([
      'iep.reviews.decisions.Change',
      'iep.reviews.decisions.Continue',
      null,
    ]);
    expect(card(page).querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('More reading');
    expect(words(card(page).querySelectorAll('.goal')[2])).toContain('validation.required');

    await page.click(radio(card(page), 2, 'Stop'));
    await save(page);
    const post = page.http.expectOne(REVIEWS);
    expect(post.request.headers.get('If-Match')).toBe('"8"');
    expect(post.request.body.decisions).toHaveLength(3);
  });

  it('gives way when somebody ended the IEP, and the page says so', async () => {
    const page = await record();
    await page.click(radio(card(page), 0, 'Change'));
    await page.click(radio(card(page), 1, 'Continue'));
    await typeIn(page, 'recommendations-new', 'More reading');
    await save(page);
    page.http
      .expectOne(REVIEWS)
      .flush({ code: 'iep.ieps.not_open' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush(completed);
    await page.render();
    expect(card(page)).toBeNull();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.ieps.not_open');
  });

  it('asks before the page is left with something in it', async () => {
    const page = await record();
    await page.click(radio(card(page), 0, 'Change'));
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });
});

describe('changing a review', () => {
  const edit = (p: Opened, item: HTMLElement) => p.click(p.button('iep.edit', item));

  it('corrects it with the goals it has, not with those of the IEP now', async () => {
    const one = { ...review, decisions: [review.decisions[0]] };
    const page = await openPlan(withReviews(one));
    await edit(page, items(page)[0]);
    const form = card(page).querySelector('app-review-form')!;
    expect(chosen(form)).toEqual(['iep.reviews.decisions.Continue']);
    await page.click(radio(form, 0, 'Stop'));
    await page.click(page.button('common.save', form));
    const put = page.http.expectOne(`${REVIEWS}/r1`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      reviewedOn: '2026-04-20',
      decisions: [{ goalId: 'g1', decision: 'Stop' }],
      recommendations: 'More reading at home',
    });
    put.flush(withReviews({ ...one, decisions: [{ ...one.decisions[0], decision: 'Stop' }] }));
    await page.render();
    expect(card(page).querySelector('app-review-form')).toBeNull();
    expect(document.activeElement).toBe(items(page)[0].querySelector('summary'));
    expect(valueOf(card(page), 'Academic - Arabic language')).toBe('iep.reviews.decisions.Stop');
  });

  it('keeps one open in which something was typed, when another becomes the latest', async () => {
    const page = await openPlan(withReviews(earlier));
    await edit(page, items(page)[0]);
    await typeIn(page, 'recommendations-r0', 'Longer tasks');
    await page.click(page.button('common.save', items(page)[0]));
    page.http.expectOne(`${REVIEWS}/r0`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...withReviews(review, earlier), version: 8 });
    await page.render();
    expect(items(page).map(isOpen)).toEqual([true, true]);
    expect(words(items(page)[1])).toContain('iep.errors.conflict');
    expect(items(page)[1].querySelector('textarea')!.value).toBe('Longer tasks');
  });

  it('folds the one that is no longer the latest', async () => {
    const page = await openPlan(withReviews(earlier));
    page.http.match(() => true);
    await page.click(page.button('iep.reviews.record', card(page)));
    await page.click(radio(card(page), 0, 'Change'));
    await page.click(radio(card(page), 1, 'Change'));
    await typeIn(page, 'recommendations-new', 'More');
    await page.click(page.button('common.save', card(page)));
    page.http.expectOne(REVIEWS).flush({ ...withReviews(review, earlier), version: 8 });
    await page.render();
    expect(items(page).map(isOpen)).toEqual([true, false]);
  });

  it('removes it after a question that names what goes with it', async () => {
    const page = await openPlan(withReviews(review));
    page.confirms.answer = false;
    const remove = () => page.click(page.button('common.remove', items(page)[0]));
    await remove();
    expect(page.asked[0]).toMatchObject({
      messageKey: 'iep.reviews.remove.message',
      params: { name: '20/04/2026' },
      danger: true,
    });
    page.http.expectNone(`${REVIEWS}/r1`);
    page.confirms.answer = true;
    await remove();
    const request = page.http.expectOne(`${REVIEWS}/r1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ ...activated, version: 8 });
    await page.render();
    expect(items(page)).toHaveLength(0);
    expect(document.activeElement!.id).toBe('reviews-title');
  });

  it('attaches a file to the review it stands in, and shows the earlier ones to a Supervisor', async () => {
    const page = await openPlan(withReviews(review, earlier));
    const input = items(page)[1].querySelector<HTMLInputElement>('#review-file-r0')!;
    const file = new File(['x'], 'notes.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await page.render();
    await page.click(page.button('iep.reviews.file.attach', items(page)[1]));
    const put = page.http.expectOne(`${REVIEWS}/r0/file`);
    expect((put.request.body as FormData).get('file')).toMatchObject({ name: 'notes.pdf' });
    const attached = {
      ...earlier,
      file: { ...timetable, id: 'v2', fileName: 'notes.pdf' },
      earlierFiles: [
        { ...timetable, id: 'v1', fileName: 'old.pdf', replacedAt: '2026-04-20T08:00:00Z' },
      ],
    };
    put.flush({ ...withReviews(review, attached), version: 8 });
    await page.render();
    const old = items(page)[1].querySelector<HTMLElement>('.earlier')!;
    expect(old.textContent).toContain('old.pdf');
    await page.click(page.button('common.files.openings.show', old));
    page.http
      .expectOne(`${IEP}/review-files/v1/openings`)
      .flush([{ openedBy: sara, openedAt: '2026-04-20T08:00:00Z' }]);
    await page.render();
    expect(dialog()!.textContent).toContain('Sara');
  });

  it('gives a reader the file, and says when it is gone', async () => {
    const file = { ...timetable, id: 'v2', fileName: 'notes.pdf' };
    const page = await openPlan(readOnly(withReviews({ ...review, file })));
    await page.click(page.button('notes.pdf', card(page)));
    page.http
      .expectOne(`${IEP}/review-files/v2/file`)
      .flush(null, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(card(page).textContent).toContain('iep.errors.reviews.file_not_found');
    expect(card(page).querySelector('form')).toBeNull();
  });
});

describe('the view of a care team member', () => {
  const MY_VIEW = `${REVIEWS}/r1/my-view`;
  const view = { ...review.views[0], canEdit: true };
  const field = (p: Opened) => card(p).querySelector<HTMLTextAreaElement>('#my-view-r1')!;

  it('is added in place, never looks required, and leaves the rest of the review alone', async () => {
    const page = await openPlan(asMona({ views: [], canAddView: true }));
    expect([...card(page).querySelectorAll('button')].map(words)).toEqual(['iep.reviews.view.add']);
    await page.click(page.button('iep.reviews.view.add', card(page)));
    expect(document.activeElement).toBe(field(page));
    expect(field(page).getAttribute('aria-required')).not.toBe('true');
    expect(card(page).querySelector('.required')).toBeNull();
    await page.click(page.button('common.save', card(page)));
    page.http.expectNone(MY_VIEW);
    expect(card(page).textContent).toContain('iep.reviews.view.empty');
    expect(card(page).textContent).not.toContain('validation.required');

    await typeIn(page, 'my-view-r1', ' She asks for help now ');
    await page.click(page.button('common.save', card(page)));
    const put = page.http.expectOne(MY_VIEW);
    expect(put.request.body).toEqual({ text: 'She asks for help now' });
    put.flush(asMona({ views: [view], canAddView: false }));
    await page.render();
    expect(field(page)).toBeNull();
    expect([...card(page).querySelectorAll('.view p')].map(words)).toEqual([
      'Mona · 21/04/2026',
      'She asks for help now',
    ]);
  });

  it('is changed by who wrote it, and is not shown twice meanwhile', async () => {
    const other = { ...review.views[0], author: sara, text: 'More pictures' };
    const page = await openPlan(asMona({ views: [other, view] }));
    await page.click(page.button('iep.reviews.view.change', card(page)));
    expect(field(page).value).toBe('She asks for help now');
    expect(card(page).querySelectorAll('.view')).toHaveLength(1);
    await typeIn(page, 'my-view-r1', 'She asks often');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    await page.click(page.button('common.save', card(page)));
    const changedAt = '2026-04-23T08:00:00Z';
    page.http
      .expectOne(MY_VIEW)
      .flush(asMona({ views: [other, { ...view, text: 'She asks often', changedAt }] }));
    await page.render();
    expect([...card(page).querySelectorAll('.view p')].map(words).slice(2)).toEqual([
      'Mona · 21/04/2026 · iep.reviews.view.changedAt 23/04/2026',
      'She asks often',
    ]);
  });

  it('is told at the top of the page when the review was removed meanwhile', async () => {
    const page = await openPlan(asMona({ views: [], canAddView: true }));
    await page.click(page.button('iep.reviews.view.add', card(page)));
    await typeIn(page, 'my-view-r1', 'She asks often');
    await page.click(page.button('common.save', card(page)));
    page.http
      .expectOne(MY_VIEW)
      .flush({ code: 'iep.reviews.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.render();
    page.http.expectOne(IEP).flush(readOnly(activated));
    await page.render();
    expect(card(page)).toBeNull();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.reviews.not_found');
  });
});

describe('a re-diagnosis beside the reviews', () => {
  const OPTIONS = '/api/v1/diagnosis/students/s1/re-diagnosis-options';
  const START = 'iep.ending.reDiagnosis.start';

  it('is offered only when it can start', async () => {
    const page = await openPlan(withReviews(review));
    expect(page.button(START)).toBeUndefined();
  });

  it('starts nothing before its dialog is confirmed, and says there why it was refused', async () => {
    const page = await openPlan({ ...withReviews(review), canStartReDiagnosis: true });
    await page.click(page.button(START, card(page)));
    const options = await vi.waitFor(() => page.http.expectOne(OPTIONS), { timeout: 5000 });
    options.flush({
      fromDiagnosisId: 'e1',
      approvedAt: '2026-03-10T08:00:00Z',
      checklists: [],
      openDiagnosisId: null,
      hasHiddenSections: false,
    });
    await page.render();
    const RE_DIAGNOSES = '/api/v1/diagnosis/students/s1/re-diagnoses';
    page.http.expectNone(RE_DIAGNOSES);
    await page.click(page.button('diagnosis.reDiagnosis.start.confirm', dialog()!));
    page.http
      .expectOne(RE_DIAGNOSES)
      .flush(
        { code: 'diagnosis.educational_diagnoses.already_open' },
        { status: 409, statusText: 'Conflict' },
      );
    await vi.waitFor(async () => {
      await page.render();
      expect(words(card(page).querySelector('[role=alert]'))).toBe(
        'diagnosis.errors.educational_diagnoses.already_open',
      );
    });
  });
});

describe('the reviews in the history', () => {
  const value = (text: string) => ({ value: text, ar: null, en: null });
  const change = (field: string, extra: Partial<HistoryChange>): HistoryChange => ({
    field,
    before: null,
    after: null,
    of: value('2026-04-20'),
    ...extra,
  });
  const line = (kind: HistoryItem['kind'], ...changes: HistoryChange[]): HistoryItem => ({
    id: kind,
    kind,
    by: sara,
    at: '2026-04-20T08:00:00Z',
    changes,
  });

  it('are named by their day in the way of the page, also within a name', async () => {
    const within = (en: string) => ({
      value: null,
      ar: `${en} (2026-04-20)`,
      en: `${en} (2026-04-20)`,
    });
    const page = await openPlan(activated, [
      line(
        'ReviewRecorded',
        change('recommendations', { after: value('Written on (2026-01-01)') }),
        change('decision', { after: value('Stop'), of: within('Level (2025-01-01)') }),
      ),
      line(
        'ReviewCorrected',
        change('reviewedOn', { before: value('2026-04-20'), after: value('2026-04-19') }),
        change('decision', {
          before: value('Stop'),
          after: value('Change'),
          of: within('Communication'),
        }),
      ),
      line('ReviewViewWritten', change('view', { after: value('Fine'), of: within('Mona') })),
      line('ReviewFileAttached', change('reviewFile', { after: value('notes.pdf') })),
    ]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map(words);
    expect(lines[0]).toContain('iep.history.fields.recommendations · 20/04/2026');
    // What a person wrote stays as it is, and so does what stands before the last brackets.
    expect(lines[0]).toContain('Written on (2026-01-01)');
    expect(lines[0]).toContain(
      'iep.history.fields.decision · Level (2025-01-01) (20/04/2026): iep.reviews.decisions.Stop',
    );
    expect(lines[1]).toContain('iep.history.fields.reviewedOn · 20/04/2026');
    expect(lines[1]).toContain('iep.history.fields.decision · Communication (20/04/2026)');
    expect(lines[2]).toContain('iep.history.fields.view · Mona (20/04/2026)');
    expect(lines[3]).toContain('iep.history.fields.reviewFile · 20/04/2026: notes.pdf');
  });
});
