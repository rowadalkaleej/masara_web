import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { DiagnosisReview, ReviewItem } from './data-access/review-models';
import { openDiagnosis } from './testing/open-diagnosis';
import {
  APPROVE,
  DIAGNOSIS,
  REVIEW,
  decided,
  naming,
  openReview,
  review,
  undecided,
} from './testing/open-review';
import { diagnosis } from './testing/sections';

const T = 'diagnosis.approval';
const E = 'diagnosis.educational_diagnoses';
const ERRORS = 'diagnosis.errors.educational_diagnoses';
const conflict = { status: 409, statusText: 'Conflict' };
const badRequest = { status: 400, statusText: 'Bad Request' };
const DIAGNOSIS_LINK = 'a[href="/diagnosis/educational-diagnoses/e1"]';

const withItems = (...items: ReviewItem[]): DiagnosisReview => ({
  ...review,
  sections: [{ ...review.sections[0], items }],
});

/** A review with a category and an outcome, so that only the test's own subject can stop the approval. */
async function openFilled(answer: DiagnosisReview = decided, outcome = 'Eligible') {
  const opened = await openReview(answer);
  await opened.category();
  await opened.outcome(outcome);
  return opened;
}

describe('the approval of an educational diagnosis', () => {
  it('needs a decision for every item, a category and an outcome, and leads to the first missing one', async () => {
    const opened = await openReview();
    const { http, el, row, field, alerts, asked, approve } = opened;
    await approve();
    expect(asked).toEqual([]);
    expect(alerts()).toContain('validation.failed');
    expect(row('i3').contains(document.activeElement)).toBe(true);
    expect(row('i3').textContent).toContain('validation.required');
    expect(row('i1').textContent).not.toContain('validation.required');

    await opened.decide('i3', 'Monitor');
    await opened.write(opened.priority('i3'), '4');
    await approve();
    expect(document.activeElement).toBe(field('#approval-category'));

    await opened.category();
    await approve();
    expect(field('#approval-outcome').contains(document.activeElement)).toBe(true);
    expect(asked).toEqual([]);
    http.expectNone(APPROVE);

    await opened.outcome('NotEligible');
    await approve();
    http.expectOne(APPROVE);
    expect(el.querySelector('.bar [role=alert]')).toBeNull();
  });

  it('confirms the proposals as they are, without a degree or recommendations', async () => {
    const { http, approve } = await openFilled();
    await approve();
    expect(http.expectOne(APPROVE).request.body).toMatchObject({
      degree: null,
      recommendations: null,
      decisions: [
        { itemId: 'i1', decision: 'AddToIep', priority: 1, note: 'Seen at home' },
        { itemId: 'i2', decision: 'Monitor', priority: 2, note: null },
        { itemId: 'i4', decision: 'AddToIep', priority: null, note: null },
      ],
    });
  });

  it('sends nothing when the confirmation is declined', async () => {
    const { http, confirms, approve, decided: chosen } = await openFilled();
    confirms.answer = false;
    await approve();
    http.expectNone(APPROVE);
    expect(chosen('i1')).toBe('AddToIep');
    confirms.answer = true;
    await approve();
    http.expectOne(APPROVE);
  });

  it.each([
    ['', 'validation.required'],
    ['0', 'validation.out_of_range'],
    ['1000', 'validation.out_of_range'],
    ['1.5', 'validation.integer'],
  ])('refuses the priority "%s" on a weak point', async (priority, message) => {
    const opened = await openFilled(withItems(naming));
    await opened.write(opened.priority('i1'), priority);
    await opened.approve();
    opened.http.expectNone(APPROVE);
    expect(opened.row('i1').textContent).toContain(message);
  });

  it('needs no priority for a weak point without action', async () => {
    const opened = await openFilled(withItems(undecided));
    await opened.decide('i3', 'NoAction');
    await opened.approve();
    expect(opened.http.expectOne(APPROVE).request.body.decisions).toEqual([
      { itemId: 'i3', decision: 'NoAction', priority: null, note: null, isNoteInternal: false },
    ]);
  });
});

describe('what can be decided', () => {
  it('is anything for a weak point, and to add a strength to the IEP or not', async () => {
    const { options } = await openReview();
    expect(options('i1')).toEqual(['AddToIep', 'Monitor', 'NoAction']);
    expect(options('i4')).toEqual(['AddToIep', 'NoAction']);
  });

  it('is asked again for an item that was to be monitored and is no weak point any more', async () => {
    const { row, decided: chosen } = await openReview(
      withItems({
        ...naming,
        isWeakPoint: false,
        isStrength: true,
        proposal: { ...naming.proposal!, decision: 'Monitor' },
      }),
    );
    expect(chosen('i1')).toBeNull();
    expect(row('i1').textContent).toContain(`${T}.noLongerFits`);
    expect(row('i1').textContent).not.toContain(`${T}.noProposal`);
    // What was proposed stays in sight.
    expect(row('i1').textContent).toContain('diagnosis.sections.proposals.decisions.Monitor');
  });

  it('is only no action for an item above the age the student has now', async () => {
    const {
      row,
      options,
      decided: chosen,
    } = await openReview(withItems({ ...naming, isWeakPoint: false }));
    expect(options('i1')).toEqual(['NoAction']);
    expect(chosen('i1')).toBeNull();
    expect(row('i1').textContent).toContain(`${T}.aboveAge`);
    expect(row('i1').textContent).toContain('diagnosis.sections.items.aboveAge');
    expect(row('i1').textContent).not.toContain('diagnosis.sections.proposals.strength');
  });

  it('is nothing in a section without weak points', async () => {
    const { el } = await openReview(withItems());
    expect(el.textContent).toContain(`${T}.nothingToDecide`);
  });
});

describe('the review date', () => {
  const DATE = '#approval-review-date';

  it('is asked for only Under observation, and is optional', async () => {
    const { http, field, outcome, approve } = await openFilled();
    expect(field(DATE)).toBeNull();
    await outcome('UnderObservation');
    expect(field(DATE)).not.toBeNull();
    await approve();
    expect(http.expectOne(APPROVE).request.body).toMatchObject({
      outcome: 'UnderObservation',
      reviewDate: null,
    });
  });

  it('is sent with Under observation', async () => {
    const { http, field, write, approve } = await openFilled(decided, 'UnderObservation');
    await write(field(DATE), '2999-01-31');
    await approve();
    expect(http.expectOne(APPROVE).request.body.reviewDate).toBe('2999-01-31');
  });

  it('is not in the past', async () => {
    const { http, el, field, write, approve } = await openFilled(decided, 'UnderObservation');
    await write(field(DATE), '2020-01-31');
    await approve();
    http.expectNone(APPROVE);
    expect(el.textContent).toContain('diagnosis.errors.past_date');
  });

  it('neither stops nor goes with another outcome chosen after it', async () => {
    const { http, field, write, outcome, approve } = await openFilled(decided, 'UnderObservation');
    await write(field(DATE), '2020-01-31');
    await outcome('Eligible');
    expect(field(DATE)).toBeNull();
    await approve();
    expect(http.expectOne(APPROVE).request.body).toMatchObject({
      outcome: 'Eligible',
      reviewDate: null,
    });
  });
});

describe('leaving the review', () => {
  const leave = () => TestBed.inject(Router).navigateByUrl('/diagnosis/my-students');

  it('asks first when something was chosen, also when the browser closes', async () => {
    const { asked, confirms, decide, decided: chosen, render } = await openReview();
    await decide('i1', 'NoAction');
    const closing = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(closing);
    expect(closing.defaultPrevented).toBe(true);

    confirms.answer = false;
    await leave();
    await render();
    expect(asked[0].titleKey).toBe('common.unsavedTitle');
    expect(chosen('i1')).toBe('NoAction');
  });

  it('asks nothing when nothing was chosen', async () => {
    const { asked, el } = await openReview();
    expect(el.querySelector(`.bar ${DIAGNOSIS_LINK}`)!.textContent).toContain('common.cancel');
    await leave();
    expect(asked).toEqual([]);
  });
});

describe('a review that is out of date', () => {
  it('is read again after a conflict, keeps what was chosen, and goes with the new version', async () => {
    const opened = await openFilled();
    const { http, el, alerts, approve, render, decided: chosen, field } = opened;
    await opened.decide('i1', 'NoAction');
    await approve();
    http.expectOne(APPROVE).flush({ code: 'common.concurrency_conflict' }, conflict);
    http.expectOne(REVIEW).flush({ ...review, version: 12 });
    await render();
    expect(alerts()).toContain(`${T}.conflict`);
    expect(chosen('i1')).toBe('NoAction');
    expect(chosen('i2')).toBe('Monitor');
    // It is new in the review, and nobody proposed anything for it.
    expect(chosen('i3')).toBeNull();
    expect(field('#approval-category').value).toContain('اضطراب طيف التوحد');

    await opened.decide('i3', 'NoAction');
    await approve();
    const { request } = http.expectOne(APPROVE);
    expect(request.headers.get('If-Match')).toBe('"12"');
    expect(request.body).toMatchObject({ categoryId: 'c1', outcome: 'Eligible' });
    expect(el.querySelector('.bar [role=alert]')).toBeNull();
  });

  it('is read again when the items to decide changed', async () => {
    const { http, alerts, approve, render, decided: chosen } = await openFilled();
    await approve();
    http.expectOne(APPROVE).flush({ code: `${E}.decisions_incomplete` }, badRequest);
    http.expectOne(REVIEW).flush(review);
    await render();
    expect(alerts()).toContain(`${ERRORS}.decisions_incomplete`);
    expect(chosen('i3')).toBeNull();
  });

  it('asks again for an item that may no longer be monitored', async () => {
    const opened = await openFilled(withItems(naming));
    const { http, approve, render } = opened;
    await opened.decide('i1', 'Monitor');
    await approve();
    http.expectOne(APPROVE).flush({ code: 'common.concurrency_conflict' }, conflict);
    http.expectOne(REVIEW).flush(withItems({ ...naming, isWeakPoint: false, isStrength: true }));
    await render();
    expect(opened.decided('i1')).toBeNull();
    await approve();
    http.expectNone(APPROVE);
  });

  it.each(['not_submitted', 'not_open', 'supervisor_only'])(
    'keeps what was chosen in sight and offers no approval any more: %s',
    async (code) => {
      const { http, el, alerts, approve, button, render, decided: chosen } = await openFilled();
      await approve();
      http.expectOne(APPROVE).flush({ code: `${E}.${code}` }, conflict);
      await render();
      expect(alerts()).toContain(`${ERRORS}.${code}`);
      expect(chosen('i1')).toBe('AddToIep');
      expect(button(`${T}.approve`)).toBeUndefined();
      expect(el.querySelector(`.bar ${DIAGNOSIS_LINK}`)!.textContent).toContain(
        'diagnosis.referrals.openDiagnosis',
      );
    },
  );

  it('ends when the conflict is that a section was returned', async () => {
    const { http, alerts, approve, button, render, decided: chosen } = await openFilled();
    await approve();
    http.expectOne(APPROVE).flush({ code: 'common.concurrency_conflict' }, conflict);
    http.expectOne(REVIEW).flush({ code: `${E}.not_submitted` }, conflict);
    await render();
    expect(alerts()).toContain(`${ERRORS}.not_submitted`);
    expect(chosen('i1')).toBe('AddToIep');
    expect(button(`${T}.approve`)).toBeUndefined();
  });
});

describe('what the API refuses in the review', () => {
  it.each([
    ['category_not_offered', '#approval-category'],
    ['outcome_required', '#approval-outcome input'],
  ])('is said on its field: %s', async (code, selector) => {
    const { http, field, alerts, approve, render } = await openFilled();
    await approve();
    http.expectOne(APPROVE).flush({ code: `${E}.${code}` }, badRequest);
    await render();
    expect(field(selector).closest('app-form-field')!.textContent).toContain(`${ERRORS}.${code}`);
    expect(alerts()).toContain('validation.failed');
    // What the API refused does not stand in the way of the next try.
    await approve();
    http.expectOne(APPROVE);
  });

  it('is said on the item it names by its place', async () => {
    const { http, row, approve, render } = await openFilled();
    await approve();
    http.expectOne(APPROVE).flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'decisions[1].priority', code: 'validation.out_of_range' }],
      },
      badRequest,
    );
    await render();
    expect(row('i1').textContent).not.toContain('validation.out_of_range');
    expect(row('i2').textContent).toContain('validation.out_of_range');
  });

  it('can be sent again when only the connection failed', async () => {
    const { http, approve, requestTo, render } = await openFilled();
    await approve();
    http.expectOne(APPROVE).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    await approve();
    http.expectOne(APPROVE).flush({ ...diagnosis, state: 'Approved' });
    // The page of the diagnosis opens.
    await requestTo(DIAGNOSIS);
  });
});

describe('opening the review', () => {
  it.each([
    ['not_submitted', 409],
    ['supervisor_only', 403],
    ['not_found', 404],
  ])('says why it cannot be opened, with a link to the diagnosis: %s', async (code, status) => {
    const { http, el, alerts, render } = await openReview(null);
    http.expectOne(REVIEW).flush({ code: `${E}.${code}` }, { status, statusText: 'Refused' });
    await render();
    expect(alerts()).toContain(`${ERRORS}.${code}`);
    expect(el.querySelector(DIAGNOSIS_LINK)).not.toBeNull();
    expect(el.querySelector('.content form')).toBeNull();
  });

  it('is for Supervisors only: anyone else is turned away before anything is asked', async () => {
    const { http, el } = await openDiagnosis('/diagnosis/educational-diagnoses/e1/review', [], {
      isHeadSupervisor: false,
      supervisorBranches: [],
    });
    expect(el.textContent).toContain('forbidden');
    http.expectNone(REVIEW);
  });

  it('can be tried again when it could not be loaded', async () => {
    const { http, row, button, render } = await openReview(null);
    http.expectOne(REVIEW).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry')!.click();
    const again = await vi.waitFor(() => http.expectOne(REVIEW));
    again.flush(review);
    await render();
    expect(row('i1')).not.toBeNull();
  });

  it('says when no medical diagnosis gives a hint for the category', async () => {
    const { field } = await openReview({ ...review, medicalCategories: [] });
    expect(field('.medical-categories').textContent).toContain(`${T}.noMedicalCategories`);
  });
});
