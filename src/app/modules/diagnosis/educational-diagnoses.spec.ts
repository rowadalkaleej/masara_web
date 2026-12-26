import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import {
  CareTeamPage,
  EducationalDiagnosis,
  EducationalDiagnosisSummary,
  StudentDiagnosisPage,
} from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import { chooseFile, diagnosis as supervised, type } from './testing/sections';

const API = '/api/v1/diagnosis';
const LIST = `${API}/students/s1/educational-diagnoses`;

const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
const student = {
  id: 's1',
  studentNumber: 'RA-1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  branchId: 'b1',
};
/** The page of a reader who changes nothing. */
const page: StudentDiagnosisPage = {
  student,
  canEdit: false,
  canAdd: false,
  canOpenFiles: false,
  canAcceptUploads: false,
  canHide: false,
  facts: {
    noorCategory: null,
    disabilityCardNumber: null,
    disabilityCardExpiry: null,
    updatedBy: null,
    updatedAt: null,
    version: null,
  },
  current: null,
  reDiagnosis: null,
  medicalDiagnoses: [],
};
const team: CareTeamPage = {
  student,
  canAddAnyone: false,
  canAddMatching: false,
  canRemove: false,
  members: [],
  requiredSpecializations: [],
};
const started: EducationalDiagnosisSummary = {
  id: 'e2',
  purpose: 'FirstDiagnosis',
  state: 'InProgress',
  startedAt: '2026-03-05T08:00:00Z',
  startedBy: sara,
};

describe("a student's educational diagnoses", () => {
  async function open() {
    const opened = await openDiagnosis('/diagnosis/students/s1');
    opened.http.expectOne(`${API}/students/s1/medical-diagnoses`).flush(page);
    await opened.render();
    opened.http.expectOne(`${API}/students/s1/care-team`).flush(team);
    const card = () => opened.el.querySelector<HTMLElement>('app-educational-diagnoses-card')!;
    return { ...opened, card };
  }

  it('are listed in the order of the API, each linking to its page', async () => {
    const { http, render, card } = await open();
    http.expectOne(LIST).flush([started, { ...started, id: 'e1' }]);
    await render();
    expect([...card().querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/diagnosis/educational-diagnoses/e2',
      '/diagnosis/educational-diagnoses/e1',
    ]);
    const first = card().querySelector('li')!.textContent!;
    expect(first).toContain('diagnosis.educational.purposes.FirstDiagnosis');
    expect(first).toContain('diagnosis.educational.states.InProgress');
    expect(first).toContain('سارة');
    expect(first).toContain('05/03/2026');
  });

  it('say when there is none', async () => {
    const { http, render, card } = await open();
    http.expectOne(LIST).flush([]);
    await render();
    expect(card().textContent).toContain('diagnosis.educational.empty');
  });

  it('can be tried again when they could not be loaded', async () => {
    const { http, render, card, button } = await open();
    http.expectOne(LIST).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry', card())!.click();
    await render();
    http.expectOne(LIST).flush([started]);
    await render();
    expect(card().querySelectorAll('a')).toHaveLength(1);
  });
});

describe('an educational diagnosis, for a reader who may not change it', () => {
  const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
  const diagnosis: EducationalDiagnosis = {
    id: 'e1',
    student,
    purpose: 'FirstDiagnosis',
    state: 'InProgress',
    referralId: 'r1',
    startedBy: sara,
    startedAt: '2026-03-05T08:00:00Z',
    consent: {
      consentDate: '2026-03-04',
      fileName: 'consent.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1,
      recordedBy: sara,
      recordedAt: '2026-03-05T09:00:00Z',
    },
    tellGuardian: null,
    tellGuardianBy: null,
    tellGuardianAt: null,
    submittedAt: null,
    cancelledBy: null,
    cancelledAt: null,
    cancelReason: null,
    weakPointLine: 7,
    isLineOverridden: false,
    isHiddenFromGuardian: false,
    canHide: false,
    sections: [],
    canEdit: false,
    canApprove: false,
    result: null,
    previousDiagnosisId: null,
    newlyLinked: null,
    version: 7,
  };

  /** Being a Supervisor is not asked: the API decides who reads it. */
  async function open(answer: EducationalDiagnosis = diagnosis) {
    const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
    opened.http.expectOne(DIAGNOSIS).flush(answer);
    await opened.render();
    return opened;
  }

  it('opens with the consent file to download, and nothing to change', async () => {
    const { http, el, button } = await open();
    expect(el.textContent).toContain('diagnosis.educational.states.InProgress');
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).not.toContain('diagnosis.consent.replaceHint');
    expect([...el.querySelectorAll('.content button')]).toEqual([button('consent.pdf')]);
    // Whoever reads the diagnosis may read its referral.
    expect(el.querySelector('a[href="/diagnosis/referrals/r1"]')).toBeTruthy();

    button('consent.pdf')!.click();
    expect(http.expectOne(`${DIAGNOSIS}/consent/file`).request.method).toBe('GET');
  });

  it("leads from the student's name to their diagnosis page", async () => {
    const { el } = await open();
    expect(el.querySelector('a[href="/diagnosis/students/s1"]')!.textContent).toContain('طالب');
  });

  it.each([
    [null, 'diagnosis.guardian.notChosen'],
    [false, 'diagnosis.guardian.notTold'],
    [true, 'diagnosis.guardian.true'],
  ])('says what was chosen about telling the guardian: %s', async (tellGuardian, text) => {
    const { el } = await open({ ...diagnosis, tellGuardian });
    expect(el.textContent).toContain(text);
  });

  it('shows nothing to someone the API refuses', async () => {
    const { http, el, render } = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
    http
      .expectOne(DIAGNOSIS)
      .flush(
        { code: 'diagnosis.educational_diagnoses.not_found' },
        { status: 404, statusText: 'Not Found' },
      );
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.educational_diagnoses.not_found',
    );
    expect(el.querySelector('.card')).toBeNull();
  });
});

describe('an educational diagnosis with unsaved input', () => {
  const DIAGNOSIS = `${API}/educational-diagnoses/e1`;

  async function open(answer: EducationalDiagnosis = supervised) {
    const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
    opened.http.expectOne(DIAGNOSIS).flush(answer);
    await opened.render();
    opened.confirms.answer = false;
    const router = TestBed.inject(Router);
    return {
      ...opened,
      /** Follows a link in the app and says whether the page was left. */
      leave: async () => {
        await router.navigateByUrl('/forbidden');
        return router.url === '/forbidden';
      },
      typeLine: (line: string) =>
        type(opened.el.querySelector<HTMLInputElement>('#weak-point-line')!, line),
      typeConsentDate: () =>
        type(opened.el.querySelector<HTMLInputElement>('#consent-date')!, '2026-03-04'),
      chooseConsent: () =>
        chooseFile(
          opened.el.querySelector<HTMLInputElement>('#consent-file')!,
          new File(['x'], 'consent.pdf', { type: 'application/pdf' }),
        ),
    };
  }

  it('is left at once while nothing was typed', async () => {
    const { asked, leave } = await open();
    expect(await leave()).toBe(true);
    expect(asked).toHaveLength(0);
  });

  it.each([
    ['another weak-point line', (o: Awaited<ReturnType<typeof open>>) => o.typeLine('5')],
    ['a consent date', (o: Awaited<ReturnType<typeof open>>) => o.typeConsentDate()],
    ['a consent file', (o: Awaited<ReturnType<typeof open>>) => o.chooseConsent()],
  ])('asks before it is left: %s', async (_, enter) => {
    const opened = await open();
    enter(opened);
    expect(await opened.leave()).toBe(false);
    expect(opened.asked.map((a) => a.titleKey)).toEqual(['common.unsavedTitle']);
    opened.confirms.answer = true;
    expect(await opened.leave()).toBe(true);
  });

  it('warns before the tab is closed', async () => {
    const { typeLine } = await open();
    const close = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(close()).toBe(false);
    typeLine('5');
    expect(close()).toBe(true);
  });

  it('asks nothing once the input is saved', async () => {
    const { http, el, asked, render, leave, typeLine } = await open();
    typeLine('5');
    el.querySelector<HTMLButtonElement>('app-weak-point-line-card [type=submit]')!.click();
    http
      .expectOne(`${DIAGNOSIS}/weak-point-line`)
      .flush({ ...supervised, weakPointLine: 5, isLineOverridden: true, version: 8 });
    await render();
    expect(await leave()).toBe(true);
    expect(asked).toHaveLength(0);
  });

  it('asks nothing once somebody else closed it, because nothing can be saved any more', async () => {
    const { http, el, asked, render, leave, typeLine } = await open();
    typeLine('5');
    el.querySelector<HTMLButtonElement>('app-weak-point-line-card [type=submit]')!.click();
    http
      .expectOne(`${DIAGNOSIS}/weak-point-line`)
      .flush(
        { code: 'diagnosis.educational_diagnoses.not_open' },
        { status: 409, statusText: 'Conflict' },
      );
    http.expectOne(DIAGNOSIS).flush({ ...supervised, state: 'Cancelled', canEdit: false });
    await render();
    expect(await leave()).toBe(true);
    expect(asked).toHaveLength(0);
  });
});
