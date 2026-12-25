import {
  CareTeamPage,
  EducationalDiagnosis,
  EducationalDiagnosisSummary,
  StudentDiagnosisPage,
} from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';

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
    // Only the Supervisors open a referral they did not send.
    expect(el.querySelector('a[href="/diagnosis/referrals/r1"]')).toBeNull();

    button('consent.pdf')!.click();
    expect(http.expectOne(`${DIAGNOSIS}/consent/file`).request.method).toBe('GET');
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
