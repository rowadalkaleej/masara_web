import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import {
  CareTeamPage,
  EducationalDiagnosisSummary,
  ReDiagnosis,
  ReDiagnosisOptions,
  StudentDiagnosisPage,
  UsedChecklist,
} from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import { API, diagnosis, sara, student, type } from './testing/sections';

const PAGE = `${API}/students/s1/medical-diagnoses`;
const T = 'diagnosis.reDiagnosis';

/** As a Supervisor reads it: the student has an approved diagnosis, and none is open. */
const ready: ReDiagnosis = {
  canStart: true,
  dueOn: null,
  setBy: null,
  setAt: null,
  version: null,
};
const page: StudentDiagnosisPage = {
  student,
  canEdit: true,
  canAdd: true,
  canOpenFiles: true,
  canAcceptUploads: false,
  canHide: true,
  facts: {
    noorCategory: null,
    disabilityCardNumber: null,
    disabilityCardExpiry: null,
    updatedBy: null,
    updatedAt: null,
    version: null,
  },
  current: {
    category: { id: 'c1', code: 'ASD', nameAr: 'اضطراب طيف التوحد', nameEn: 'Autism spectrum' },
    degree: 'Moderate',
    educationalDiagnosisId: 'e1',
    approvedAt: '2026-03-12T08:00:00Z',
  },
  reDiagnosis: ready,
  medicalDiagnoses: [],
};
/** For a reader who changes nothing. */
const reader = { canEdit: false, canAdd: false, canOpenFiles: false };
const team: CareTeamPage = {
  student,
  canAddAnyone: false,
  canAddMatching: false,
  canRemove: false,
  members: [],
  requiredSpecializations: [],
};
const first: EducationalDiagnosisSummary = {
  id: 'e1',
  purpose: 'FirstDiagnosis',
  state: 'Approved',
  startedAt: '2026-03-05T08:00:00Z',
  startedBy: sara,
};

async function open(answer: Partial<StudentDiagnosisPage> = {}, list = [first]) {
  const opened = await openDiagnosis('/diagnosis/students/s1');
  const { http, el, render } = opened;
  http.expectOne(PAGE).flush({ ...page, ...answer });
  await render();
  http.expectOne(`${API}/students/s1/care-team`).flush(team);
  http.expectOne(`${API}/students/s1/educational-diagnoses`).flush(list);
  await render();
  return {
    ...opened,
    card: () => el.querySelector<HTMLElement>('app-re-diagnosis-card .card'),
    alert: () => el.querySelector('[role=alert]')?.textContent ?? '',
    /** The next request that reads the page again. */
    readAgain: async (latest: Partial<StudentDiagnosisPage>) => {
      const again = await vi.waitFor(() => http.expectOne(PAGE));
      again.flush({ ...page, ...latest });
      await render();
    },
  };
}

describe('the re-diagnosis of a student', () => {
  it('is offered to a Supervisor once a diagnosis is approved', async () => {
    const { card, button } = await open();
    expect(button(`${T}.start.action`, card()!)).toBeTruthy();
    expect(card()!.textContent).toContain(`${T}.noDueDate`);
  });

  it('is not shown while no diagnosis is approved', async () => {
    const { card } = await open({ current: null, reDiagnosis: null });
    expect(card()).toBeNull();
  });

  it('is not shown to a reader, who may neither start it nor set its date', async () => {
    const { card } = await open({ ...reader, reDiagnosis: { ...ready, canStart: false } });
    expect(card()).toBeNull();
  });

  it('cannot start while a diagnosis is open, and says so', async () => {
    const { card, button } = await open({ reDiagnosis: { ...ready, canStart: false } });
    expect(button(`${T}.start.action`)).toBeUndefined();
    expect(card()!.textContent).toContain(`${T}.openFirst`);
  });

  it.each(['Withdrawn', 'Transferred', 'Graduated'])(
    'cannot start for a student who left, and says so: %s',
    async (status) => {
      const { card, button } = await open({
        student: { ...student, status },
        reDiagnosis: { ...ready, canStart: false },
      });
      expect(card()!.textContent).toContain(`${T}.studentLeft`);
      expect(card()!.textContent).not.toContain(`${T}.openFirst`);
      expect(button(`${T}.start.action`)).toBeUndefined();
      expect(button(`${T}.setDate`)).toBeUndefined();
    },
  );

  it('keeps the date of a student who left, which can only be cleared', async () => {
    const { card, button } = await open({
      student: { ...student, status: 'Withdrawn' },
      reDiagnosis: { ...ready, canStart: false, dueOn: '2999-05-06', setBy: sara, version: 3 },
    });
    expect(card()!.textContent).toContain('06/05/2999');
    expect(button(`${T}.changeDate`)).toBeUndefined();
    expect(button(`${T}.clearDate`)).toBeTruthy();
  });

  it.each(['Applicant', 'Suspended'])('can start for a student who is %s', async (status) => {
    const { button } = await open({ student: { ...student, status } });
    expect(button(`${T}.start.action`)).toBeTruthy();
    expect(button(`${T}.setDate`)).toBeTruthy();
  });
});

describe('earlier diagnoses', () => {
  const LATEST = 'diagnosis.educational.latestApproved';
  const EARLIER = 'diagnosis.educational.earlierApproved';

  it('stay in the list, told apart by purpose, start and which one is the latest approved', async () => {
    const { el } = await open({ current: { ...page.current!, educationalDiagnosisId: 'e2' } }, [
      {
        ...first,
        id: 'e3',
        purpose: 'ReDiagnosis',
        state: 'InProgress',
        startedAt: '2028-03-05T08:00:00Z',
      },
      { ...first, id: 'e2', purpose: 'ReDiagnosis', startedAt: '2027-03-05T08:00:00Z' },
      first,
    ]);
    const rows = [...el.querySelectorAll('app-educational-diagnoses-card li')];
    // The date is in the link, so that a screen reader's list of links tells two re-diagnoses apart.
    expect(rows.map((r) => r.querySelector('a')!.textContent!.replace(/\s+/g, ' ').trim())).toEqual(
      [
        'diagnosis.educational.purposes.ReDiagnosis · 05/03/2028',
        'diagnosis.educational.purposes.ReDiagnosis · 05/03/2027',
        'diagnosis.educational.purposes.FirstDiagnosis · 05/03/2026',
      ],
    );
    const marks = rows.map((r) => [LATEST, EARLIER].filter((m) => r.textContent!.includes(m)));
    expect(marks).toEqual([[], [LATEST], [EARLIER]]);
  });

  it('are linked to from the re-diagnosis that was copied from them', async () => {
    const { http, el, render } = await openDiagnosis('/diagnosis/educational-diagnoses/e2');
    http.expectOne(`${API}/educational-diagnoses/e2`).flush({
      ...diagnosis,
      id: 'e2',
      purpose: 'ReDiagnosis',
      referralId: null,
      canEdit: false,
      previousDiagnosisId: 'e1',
    });
    await render();
    expect(el.textContent).toContain('diagnosis.educational.purposes.ReDiagnosis');
    expect(
      el.querySelector('a[href="/diagnosis/educational-diagnoses/e1"]')!.textContent,
    ).toContain('diagnosis.educational.openPrevious');
  });

  it('are linked to beside the referral that started the re-diagnosis', async () => {
    const { http, el, render } = await openDiagnosis('/diagnosis/educational-diagnoses/e2');
    http.expectOne(`${API}/educational-diagnoses/e2`).flush({
      ...diagnosis,
      id: 'e2',
      purpose: 'ReDiagnosis',
      referralId: 'r1',
      previousDiagnosisId: 'e1',
    });
    await render();
    expect(el.textContent).toContain('diagnosis.educational.purposes.ReDiagnosis');
    expect(el.querySelector('a[href="/diagnosis/referrals/r1"]')).toBeTruthy();
    expect(el.querySelector('a[href="/diagnosis/educational-diagnoses/e1"]')).toBeTruthy();
  });
});

describe('starting a re-diagnosis', () => {
  const OPTIONS = `${API}/students/s1/re-diagnosis-options`;
  const START = `${API}/students/s1/re-diagnoses`;
  const hearing: UsedChecklist = {
    checklistId: 'cl1',
    name: { ar: 'تقييم السمع', en: 'Hearing assessment' },
    usedVersion: 1,
    newerVersion: null,
  };
  const speaking: UsedChecklist = {
    checklistId: 'cl2',
    name: { ar: 'تقييم النطق', en: 'Speech assessment' },
    usedVersion: 2,
    newerVersion: 3,
  };
  const options: ReDiagnosisOptions = {
    fromDiagnosisId: 'e1',
    approvedAt: '2026-03-12T08:00:00Z',
    checklists: [hearing, speaking],
    openDiagnosisId: null,
    hasHiddenSections: false,
  };

  async function openDialog(answer: Partial<ReDiagnosisOptions> = {}) {
    const opened = await open();
    const { http, button, render } = opened;
    button(`${T}.start.action`)!.click();
    await render();
    http.expectOne(OPTIONS).flush({ ...options, ...answer });
    await render();
    const dialog = document.querySelector<HTMLElement>('app-start-re-diagnosis-dialog')!;
    return {
      ...opened,
      dialog,
      start: () => button(`${T}.start.confirm`, dialog),
      radios: () => [...dialog.querySelectorAll<HTMLInputElement>('input[type=radio]')],
    };
  }

  it('shows the last approved diagnosis that it copies', async () => {
    const { dialog } = await openDialog();
    expect(dialog.textContent).toContain('12/03/2026');
    expect(dialog.querySelector('a')!.getAttribute('href')).toBe(
      '/diagnosis/educational-diagnoses/e1',
    );
  });

  it.each([true, false])(
    'says that sections hidden from the guardian stay hidden only when there are some: %s',
    async (hasHiddenSections) => {
      const { dialog } = await openDialog({ hasHiddenSections });
      expect(dialog.textContent!.includes(`${T}.start.hiddenStay`)).toBe(hasHiddenSections);
    },
  );

  it('asks for the version only where the catalog has a newer one, with that of last time chosen', async () => {
    const { dialog, radios } = await openDialog();
    expect(dialog.querySelectorAll('mat-radio-group')).toHaveLength(1);
    expect(dialog.textContent).toContain('تقييم النطق');
    expect(dialog.textContent).not.toContain('تقييم السمع');
    expect(radios().map((r) => r.checked)).toEqual([true, false]);
  });

  it('asks nothing when no checklist has a newer version', async () => {
    const { dialog, start } = await openDialog({ checklists: [hearing] });
    expect(dialog.querySelector('mat-radio-group')).toBeNull();
    expect(start()).toBeTruthy();
  });

  it('keeps the versions of last time, and opens the new diagnosis', async () => {
    const { http, start } = await openDialog();
    start()!.click();
    const request = http.expectOne(START);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ useNewVersionOf: [] });
    request.flush(
      {
        ...diagnosis,
        id: 'e2',
        purpose: 'ReDiagnosis',
        referralId: null,
        previousDiagnosisId: 'e1',
      },
      { status: 201, statusText: 'Created' },
    );
    await vi.waitFor(() =>
      expect(TestBed.inject(Router).url).toBe('/diagnosis/educational-diagnoses/e2'),
    );
  });

  it('takes the new version of the checklist that the Supervisor chose it for', async () => {
    const { http, radios, start, render } = await openDialog({
      checklists: [speaking, { ...speaking, checklistId: 'cl3' }],
    });
    radios()[1].click();
    await render();
    start()!.click();
    expect(http.expectOne(START).request.body).toEqual({ useNewVersionOf: ['cl2'] });
  });

  it('cannot start beside an open diagnosis, and links to that one', async () => {
    const { dialog, start } = await openDialog({ openDiagnosisId: 'e9' });
    expect(start()).toBeUndefined();
    expect(dialog.textContent).toContain(`${T}.openFirst`);
    expect(dialog.querySelector('a[href="/diagnosis/educational-diagnoses/e9"]')).toBeTruthy();
  });

  it.each([
    [409, 'already_open'],
    [409, 'no_approved_diagnosis'],
    [400, 'checklist_not_used'],
  ])('closes, says why and loads the page again on %s %s', async (status, code) => {
    const { http, start, card, alert, readAgain } = await openDialog();
    start()!.click();
    http
      .expectOne(START)
      .flush(
        { code: `diagnosis.educational_diagnoses.${code}` },
        { status, statusText: 'Refused' },
      );
    await readAgain({ reDiagnosis: { ...ready, canStart: false } });
    expect(alert()).toContain(`diagnosis.errors.educational_diagnoses.${code}`);
    expect(card()!.textContent).toContain(`${T}.openFirst`);
  });

  it('closes, says why and loads the page again when the student left meanwhile', async () => {
    const { http, start, card, alert, readAgain } = await openDialog();
    start()!.click();
    http
      .expectOne(START)
      .flush({ code: 'diagnosis.referrals.student_left' }, { status: 409, statusText: 'Conflict' });
    await readAgain({
      student: { ...student, status: 'Withdrawn' },
      reDiagnosis: { ...ready, canStart: false },
    });
    expect(alert()).toContain('diagnosis.errors.referrals.student_left');
    expect(card()!.textContent).toContain(`${T}.studentLeft`);
  });

  it('lists the diagnosis that another Supervisor started first', async () => {
    const { http, el, start, render, readAgain } = await openDialog();
    start()!.click();
    http
      .expectOne(START)
      .flush(
        { code: 'diagnosis.educational_diagnoses.already_open' },
        { status: 409, statusText: 'Conflict' },
      );
    await readAgain({ reDiagnosis: { ...ready, canStart: false } });
    http
      .expectOne(`${API}/students/s1/educational-diagnoses`)
      .flush([{ ...first, id: 'e9', purpose: 'ReDiagnosis', state: 'InProgress' }, first]);
    await render();
    expect(
      el.querySelector(
        'app-educational-diagnoses-card a[href="/diagnosis/educational-diagnoses/e9"]',
      ),
    ).toBeTruthy();
  });

  it('can be tried again when the last diagnosis could not be loaded', async () => {
    const { http, button, render } = await open();
    button(`${T}.start.action`)!.click();
    await render();
    http.expectOne(OPTIONS).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    const dialog = document.querySelector<HTMLElement>('app-start-re-diagnosis-dialog')!;
    button('common.retry', dialog)!.click();
    http.expectOne(OPTIONS).flush(options);
    await render();
    expect(dialog.textContent).toContain('12/03/2026');
  });
});

describe('the due date of a re-diagnosis', () => {
  const DUE = `${API}/students/s1/re-diagnosis-due-date`;
  const due: ReDiagnosis = {
    canStart: true,
    dueOn: '2999-05-06',
    setBy: sara,
    setAt: '2026-04-01T08:00:00Z',
    version: 3,
  };

  it('is read by everyone, with who set it, and changed by a Supervisor only', async () => {
    const { card } = await open({ ...reader, reDiagnosis: { ...due, canStart: false } });
    expect(card()!.textContent).toContain('06/05/2999');
    expect(card()!.textContent).toContain('سارة');
    expect(card()!.textContent).toContain('01/04/2026');
    expect(card()!.textContent).not.toContain(`${T}.openFirst`);
    expect(card()!.querySelectorAll('button')).toHaveLength(0);
  });

  it('is set by a Supervisor, and shown without loading the page again', async () => {
    const { http, card, button, render } = await open();
    expect(button(`${T}.clearDate`)).toBeUndefined();
    button(`${T}.setDate`)!.click();
    await render();
    type(card()!.querySelector('input')!, '2999-05-06');
    button('common.save', card()!)!.click();
    const request = http.expectOne(DUE);
    expect(request.request.method).toBe('PUT');
    // No date was ever set, so there is no version to match.
    expect(request.request.headers.has('If-Match')).toBe(false);
    expect(request.request.body).toEqual({ dueOn: '2999-05-06' });
    request.flush({ ...due, version: 1 });
    await render();
    expect(card()!.textContent).toContain('06/05/2999');
    expect(card()!.querySelector('form')).toBeNull();
  });

  it('is changed with its version', async () => {
    const { http, card, button, render } = await open({ reDiagnosis: due });
    button(`${T}.changeDate`)!.click();
    await render();
    expect(card()!.querySelector('input')!.value).toBe('06/05/2999');
    type(card()!.querySelector('input')!, '2999-06-07');
    button('common.save', card()!)!.click();
    const request = http.expectOne(DUE);
    expect(request.request.headers.get('If-Match')).toBe('"3"');
    expect(request.request.body).toEqual({ dueOn: '2999-06-07' });
  });

  it('gives the focus to "Set date" once it is cleared', async () => {
    const { http, button, render } = await open({ reDiagnosis: due });
    button(`${T}.clearDate`)!.focus();
    button(`${T}.clearDate`)!.click();
    await render();
    expectFocusWaitsOn(`${T}.clearDate`);
    http.expectOne(DUE).flush({ ...ready, version: 4 });
    await render();
    expectFocusOn(`${T}.setDate`);
  });

  it('is cleared', async () => {
    const { http, card, button, render } = await open({ reDiagnosis: due });
    button(`${T}.clearDate`)!.click();
    const request = http.expectOne(DUE);
    expect(request.request.headers.get('If-Match')).toBe('"3"');
    expect(request.request.body).toEqual({ dueOn: null });
    request.flush({ ...ready, setBy: sara, setAt: '2026-04-02T08:00:00Z', version: 4 });
    await render();
    expect(card()!.textContent).toContain(`${T}.noDueDate`);
  });

  it('is shown when it lies in the past, and can be changed', async () => {
    const { http, card, button, render } = await open({
      reDiagnosis: { ...due, dueOn: '2020-05-06' },
    });
    expect(card()!.textContent).toContain('06/05/2020');
    button(`${T}.changeDate`)!.click();
    await render();
    type(card()!.querySelector('input')!, '2999-06-07');
    button('common.save', card()!)!.click();
    const request = http.expectOne(DUE);
    expect(request.request.body).toEqual({ dueOn: '2999-06-07' });
    request.flush({ ...due, dueOn: '2999-06-07', version: 4 });
    await render();
    expect(card()!.textContent).toContain('07/06/2999');
  });

  it('is cleared when it lies in the past', async () => {
    const { http, button } = await open({ reDiagnosis: { ...due, dueOn: '2020-05-06' } });
    button(`${T}.clearDate`)!.click();
    expect(http.expectOne(DUE).request.body).toEqual({ dueOn: null });
  });

  it('cannot be empty or in the past', async () => {
    const { http, card, button, render } = await open();
    button(`${T}.setDate`)!.click();
    await render();
    button('common.save', card()!)!.click();
    await render();
    expect(card()!.textContent).toContain('validation.required');
    type(card()!.querySelector('input')!, '2020-01-01');
    button('common.save', card()!)!.click();
    await render();
    expect(card()!.textContent).toContain('diagnosis.errors.past_date');
    http.expectNone(DUE);
  });

  it('stays in the form when the API says that it is in the past', async () => {
    const { http, card, button, render } = await open({ reDiagnosis: due });
    button(`${T}.changeDate`)!.click();
    await render();
    button('common.save', card()!)!.click();
    http
      .expectOne(DUE)
      .flush(
        { code: 'diagnosis.educational_diagnoses.due_date_in_past' },
        { status: 400, statusText: 'Bad Request' },
      );
    await render();
    expect(card()!.querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.educational_diagnoses.due_date_in_past',
    );
    expect(card()!.querySelector('input')).toBeTruthy();
  });

  it.each([
    [409, 'common.concurrency_conflict', 'concurrency_conflict'],
    [409, 'diagnosis.educational_diagnoses.no_approved_diagnosis', 'no_approved_diagnosis'],
    [404, 'diagnosis.students.not_found', 'students.not_found'],
    [409, 'diagnosis.referrals.student_left', 'errors.referrals.student_left'],
  ])('says why and loads the page again on %s %s', async (status, code, key) => {
    const { http, card, button, alert, readAgain } = await open({ reDiagnosis: due });
    button(`${T}.clearDate`)!.click();
    http.expectOne(DUE).flush({ code }, { status, statusText: 'Refused' });
    await readAgain({ reDiagnosis: { ...due, dueOn: '2999-09-09', version: 4 } });
    expect(alert()).toContain(key);
    expect(card()!.textContent).toContain('09/09/2999');
  });
});
