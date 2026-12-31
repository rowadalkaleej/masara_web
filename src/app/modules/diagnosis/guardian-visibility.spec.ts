import {
  EducationalDiagnosis,
  MedicalDiagnosisItem,
  MedicalFile,
  StudentDiagnosisPage,
} from './data-access/models';
import { expectFocusWaitsOn } from '@shared/testing';
import { openDiagnosis } from './testing/open-diagnosis';
import { openSectionPage } from './testing/open-section';
import { API, diagnosis, motor, openSection, sara, section, student } from './testing/sections';

const T = 'diagnosis.visibility';
const HIDE = `${T}.hide`;
const SHOW = `${T}.show`;
const noContent = { status: 204, statusText: 'No Content' };

const file: MedicalFile = {
  id: 'f1',
  kind: 'Audiogram',
  fileName: 'hearing.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  attachedBy: sara,
  attachedAt: '2026-02-03T08:00:00Z',
  guardianUpload: null,
  isHiddenFromGuardian: false,
};
const autism: MedicalDiagnosisItem = {
  id: 'm1',
  diagnosis: { id: 'd1', code: 'ASD', nameAr: 'التوحد', nameEn: 'Autism' },
  category: { id: 'c1', code: 'NEURO', nameAr: 'نمائي', nameEn: 'Neurodevelopmental' },
  subtype: null,
  severity: null,
  reportCode: null,
  diagnosedOn: null,
  bodyType: null,
  bodyName: null,
  professionalName: null,
  reportNumber: null,
  reportDate: null,
  recommendations: null,
  notes: null,
  state: 'Current',
  enteredBy: sara,
  enteredAt: '2026-02-01T08:00:00Z',
  noLongerAppliesBy: null,
  noLongerAppliesAt: null,
  version: 3,
  report: 'Missing',
  reportExpectedOn: null,
  files: [file],
  isHiddenFromGuardian: false,
};
/** As a Supervisor reads it. */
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
  current: null,
  medicalDiagnoses: [autism],
  reDiagnosis: null,
};
/** Who reads the page and may change nothing on it. */
const reader = { canEdit: false, canAdd: false, canHide: false };

describe('what a Supervisor hides from the guardian on the diagnosis page', () => {
  const PAGE = `${API}/students/s1/medical-diagnoses`;
  const RECORD = `${API}/medical-diagnoses/m1/guardian-visibility`;
  const FILE = `${API}/medical-files/f1/guardian-visibility`;

  async function open(answer: Partial<StudentDiagnosisPage> = {}) {
    const opened = await openDiagnosis('/diagnosis/students/s1');
    opened.http.expectOne(PAGE).flush({ ...page, ...answer });
    await opened.render();
    const head = () =>
      opened.el.querySelector<HTMLElement>('app-medical-diagnosis-record .head .actions')!;
    const files = () => opened.el.querySelector<HTMLElement>('app-medical-files ul')!;
    return { ...opened, head, files };
  }
  const withFile = (rest: Partial<MedicalFile>): Partial<StudentDiagnosisPage> => ({
    medicalDiagnoses: [{ ...autism, files: [{ ...file, ...rest }] }],
  });

  it('is nothing by default', async () => {
    const { el } = await open();
    expect(el.textContent).not.toContain(`${T}.hidden`);
  });

  it('can be a medical diagnosis, which is marked with its files from then on', async () => {
    const { http, asked, button, render, head } = await open();
    button(HIDE, head())!.click();
    const request = http.expectOne(RECORD);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ isHidden: true });
    expect(request.request.headers.has('If-Match')).toBe(false);
    request.flush(null, noContent);
    await render();
    expect(head().textContent).toContain(`${T}.hidden.record`);
    expect(button(HIDE, head())).toBeUndefined();
    // Hiding notifies nobody, so there is nothing to say first.
    expect(asked).toEqual([]);
  });

  it('can be one file of it', async () => {
    const { http, button, render, head, files } = await open();
    button(HIDE, files())!.click();
    const request = http.expectOne(FILE);
    expect(request.request.body).toEqual({ isHidden: true });
    request.flush(null, noContent);
    await render();
    expect(files().textContent).toContain(`${T}.hidden.file`);
    expect(head().textContent).not.toContain(`${T}.hidden`);
  });

  it.each([
    [
      'a medical diagnosis',
      RECORD,
      { medicalDiagnoses: [{ ...autism, isHiddenFromGuardian: true }] },
    ],
    ['a file', FILE, withFile({ isHiddenFromGuardian: true })],
  ])('is shown again after saying that the guardian is notified: %s', async (_, url, answer) => {
    const { http, el, asked, confirms, button, render } = await open(answer);
    confirms.answer = false;
    button(SHOW)!.click();
    await render();
    expect(asked).toHaveLength(1);
    expect(asked[0].messageKey).toBe(`${T}.confirmShow.message`);
    http.expectNone(url);

    confirms.answer = true;
    button(SHOW)!.click();
    await render();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ isHidden: false });
    request.flush(null, noContent);
    await render();
    expect(el.textContent).not.toContain(`${T}.hidden`);
  });

  it('promises no notification for a file whose medical diagnosis stays hidden', async () => {
    const { http, asked, button, render, files } = await open({
      medicalDiagnoses: [
        {
          ...autism,
          isHiddenFromGuardian: true,
          files: [{ ...file, isHiddenFromGuardian: true }],
        },
      ],
    });
    button(SHOW, files())!.click();
    await render();
    expect(asked).toEqual([]);
    expect(http.expectOne(FILE).request.body).toEqual({ isHidden: false });
  });

  it('is marked for a reader who cannot change it', async () => {
    const { button, head, files } = await open({
      ...reader,
      medicalDiagnoses: [
        {
          ...autism,
          isHiddenFromGuardian: true,
          files: [{ ...file, isHiddenFromGuardian: true }],
        },
      ],
    });
    expect(head().textContent).toContain(`${T}.hidden.record`);
    expect(files().textContent).toContain(`${T}.hidden.file`);
    expect(button(SHOW)).toBeUndefined();
    expect(button(HIDE)).toBeUndefined();
  });

  it('says beside the button why the API refused, until it is tried again', async () => {
    const { http, button, render, head } = await open();
    const alert = () => head().querySelector('[role=alert]');
    button(HIDE, head())!.focus();
    button(HIDE, head())!.click();
    await render();
    expectFocusWaitsOn(HIDE);
    http
      .expectOne(RECORD)
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await render();
    expect(alert()!.textContent).toContain('definitions.errors.concurrency_conflict');
    button(HIDE, head())!.click();
    await render();
    expect(alert()).toBeNull();
  });

  it('is loaded again with the reason when the user may no longer change it', async () => {
    const { http, el, button, render, head } = await open();
    button(HIDE, head())!.click();
    http
      .expectOne(RECORD)
      .flush(
        { code: 'diagnosis.visibility.supervisor_only' },
        { status: 403, statusText: 'Forbidden' },
      );
    await render();
    http.expectOne(PAGE).flush({ ...page, ...reader });
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.visibility.supervisor_only',
    );
    expect(button(HIDE)).toBeUndefined();
  });
});

describe('what a Supervisor hides from the guardian of an educational diagnosis', () => {
  const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
  const WHOLE = `${DIAGNOSIS}/guardian-visibility`;
  const SECTION = `${API}/sections/sec1/guardian-visibility`;
  const supervised: EducationalDiagnosis = {
    ...diagnosis,
    canHide: true,
    sections: [openSection, { ...openSection, id: 'sec2', discipline: motor }],
  };
  const approved: EducationalDiagnosis = { ...supervised, state: 'Approved', canEdit: false };

  async function open(answer: EducationalDiagnosis = supervised) {
    const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
    opened.http.expectOne(DIAGNOSIS).flush(answer);
    await opened.render();
    const card = () => opened.el.querySelector<HTMLElement>('app-guardian-view-card')!;
    const rows = () => [...opened.el.querySelectorAll<HTMLElement>('app-sections-card .section')];
    return { ...opened, card, rows };
  }

  it('can be the whole diagnosis before it is approved, which the guardian sees from approval on otherwise', async () => {
    const { http, card, button, render } = await open();
    expect(card().textContent).toContain(`${T}.diagnosis.fromApproval`);
    button(HIDE, card())!.click();
    const request = http.expectOne(WHOLE);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ isHidden: true });
    request.flush(null, noContent);
    await render();
    expect(card().textContent).toContain(`${T}.hidden.diagnosis`);
    expect(card().textContent).toContain(`${T}.diagnosis.notEvenApproved`);
    expect(card().textContent).not.toContain(`${T}.diagnosis.fromApproval`);
  });

  it('can be one section, also before approval', async () => {
    const { http, card, rows, button, render } = await open();
    button(HIDE, rows()[0])!.click();
    const request = http.expectOne(SECTION);
    expect(request.request.body).toEqual({ isHidden: true });
    request.flush(null, noContent);
    await render();
    expect(rows()[0].textContent).toContain(`${T}.hidden.section`);
    expect(rows()[1].textContent).not.toContain(`${T}.hidden`);
    expect(card().textContent).not.toContain(`${T}.hidden`);
  });

  it('is shown again after approval once it was said that the guardian is notified', async () => {
    const { http, asked, card, button, render } = await open({
      ...approved,
      isHiddenFromGuardian: true,
    });
    expect(card().textContent).toContain(`${T}.diagnosis.hidden`);
    button(SHOW, card())!.click();
    await render();
    expect(asked[0].messageKey).toBe(`${T}.confirmShow.message`);
    http.expectOne(WHOLE).flush(null, noContent);
    await render();
    expect(card().textContent).toContain(`${T}.diagnosis.seen`);
    expect(card().textContent).not.toContain(`${T}.hidden`);
  });

  it.each([
    ['approved and seen', approved, 1],
    ['approved and hidden as a whole', { ...approved, isHiddenFromGuardian: true }, 0],
    ['not approved', supervised, 0],
  ])(
    'promises a notification for a section only when the guardian then sees it: %s',
    async (_, answer, times) => {
      const { http, asked, rows, button, render } = await open({
        ...answer,
        sections: [{ ...openSection, isHiddenFromGuardian: true }],
      });
      button(SHOW, rows()[0])!.click();
      await render();
      expect(asked).toHaveLength(times);
      expect(http.expectOne(SECTION).request.body).toEqual({ isHidden: false });
    },
  );

  it('is marked for a reader who cannot change it', async () => {
    const { card, rows, button } = await open({
      ...approved,
      canHide: false,
      isHiddenFromGuardian: true,
      sections: [{ ...openSection, isHiddenFromGuardian: true }],
    });
    expect(card().textContent).toContain(`${T}.hidden.diagnosis`);
    expect(rows()[0].textContent).toContain(`${T}.hidden.section`);
    expect(button(SHOW)).toBeUndefined();
    expect(button(HIDE)).toBeUndefined();
  });

  it('is not asked for a cancelled diagnosis, which no guardian ever sees', async () => {
    const { card, button } = await open({ ...supervised, state: 'Cancelled', canEdit: false });
    expect(card().textContent).toContain(`${T}.diagnosis.never`);
    expect(button(HIDE)).toBeUndefined();
  });

  it('is marked on the page of a hidden section too', async () => {
    const { el } = await openSectionPage({ ...section, isHiddenFromGuardian: true });
    expect(el.textContent).toContain(`${T}.hidden.section`);
  });
});
