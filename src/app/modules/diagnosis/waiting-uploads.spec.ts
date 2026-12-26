import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, DEFINITION_TYPES, provideHttp, provideTheme } from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import {
  MedicalDiagnosisItem,
  MedicalFile,
  StudentDiagnosisPage,
  WaitingUpload,
} from './data-access/models';
import { StudentDiagnosisPageView } from './feature-student-diagnosis/student-diagnosis-page';

const API = '/api/v1/diagnosis';
const PAGE = `${API}/students/s1/medical-diagnoses`;
const UPLOADS = `${API}/students/s1/report-uploads`;
const ACCEPT = `${API}/report-uploads/w1/accept`;
const FILE = `${API}/report-uploads/w1/file`;

const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
const noura = { id: 'u9', fullName: 'نورة', fullNameEn: 'Noura' };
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
  files: [],
  isHiddenFromGuardian: false,
};
const hearing: MedicalDiagnosisItem = {
  ...autism,
  id: 'm2',
  diagnosis: { id: 'd2', code: 'HEAR', nameAr: 'ضعف السمع', nameEn: 'Hearing loss' },
  enteredAt: '2026-01-10T08:00:00Z',
  state: 'NoLongerApplies',
  noLongerAppliesBy: sara,
  noLongerAppliesAt: '2026-01-20T08:00:00Z',
};
const page: StudentDiagnosisPage = {
  student: {
    id: 's1',
    studentNumber: 'RA-1',
    fullNameAr: 'طالب',
    fullNameEn: 'Student',
    status: 'Active',
    branchId: 'b1',
  },
  canEdit: true,
  canAdd: true,
  canOpenFiles: true,
  canAcceptUploads: true,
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
  medicalDiagnoses: [autism, hearing],
};
const first: WaitingUpload = {
  id: 'w1',
  fileName: 'clinic.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  uploadedBy: noura,
  uploadedAt: '2026-03-02T08:00:00Z',
  version: 7,
};
const second: WaitingUpload = {
  ...first,
  id: 'w2',
  fileName: 'photo.jpg',
  contentType: 'image/jpeg',
  uploadedAt: '2026-03-03T08:00:00Z',
};
/** The file of the first upload once Sara has accepted it. */
const report: MedicalFile = {
  id: 'f1',
  kind: 'Report',
  fileName: 'clinic.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  attachedBy: sara,
  attachedAt: '2026-03-05T09:30:00Z',
  guardianUpload: {
    uploadedBy: noura,
    uploadedAt: '2026-03-02T08:00:00Z',
    acceptedBy: sara,
    acceptedAt: '2026-03-05T09:30:00Z',
  },
  isHiddenFromGuardian: false,
};

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("the uploads of a guardian on the student's diagnosis page", () => {
  let http: HttpTestingController;
  let el: HTMLElement;
  let detect: () => void;

  async function render() {
    await settle();
    detect();
    await settle();
    detect();
  }

  /** Opens the page. `null` leaves the request for the uploads unanswered. */
  async function open(
    uploads: WaitingUpload[] | null,
    answer: Partial<StudentDiagnosisPage> = {},
  ): Promise<void> {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            permissions: () => new Set(),
            user: () => ({ id: 'u1', mustChangePassword: false }),
            hasPermission: () => false,
            hasPermissionAny: () => false,
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StudentDiagnosisPageView);
    fixture.componentRef.setInput('studentId', 's1');
    el = fixture.nativeElement;
    detect = () => fixture.detectChanges();
    await render();
    http.expectOne(PAGE).flush({ ...page, ...answer });
    await render();
    if (uploads) {
      http.expectOne(UPLOADS).flush(uploads);
      await render();
    }
  }

  const card = () => el.querySelector<HTMLElement>('app-waiting-uploads-card section');
  const rows = () => [...card()!.querySelectorAll<HTMLElement>('li')];
  const records = () => [...el.querySelectorAll<HTMLElement>('app-medical-diagnosis-record')];
  const names = () => records().map((r) => r.querySelector('h3')!.textContent);
  const button = (key: string, root: ParentNode = el) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(key));
  const missing = (record: HTMLElement) =>
    record.textContent!.includes('diagnosis.report.states.Missing');

  it('wait above the medical diagnoses, each with who sent it and when, the oldest first', async () => {
    await open([first, second]);
    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('clinic.pdf');
    expect(rows()[0].textContent).toContain('نورة');
    expect(rows()[0].textContent).toContain('02/03/2026 11:00');
    expect(rows()[1].textContent).toContain('photo.jpg');
    const medical = el.querySelector('app-medical-diagnoses-card')!;
    expect(
      card()!.compareDocumentPosition(medical) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('do not count while they wait: the records and their "report missing" mark stay as they are', async () => {
    await open([first]);
    expect(names()).toEqual(['التوحد', 'ضعف السمع']);
    expect(missing(records()[0])).toBe(true);
    expect(
      records()
        .map((r) => r.textContent)
        .join(),
    ).not.toContain('clinic.pdf');
  });

  it('show no card while nothing waits', async () => {
    await open([]);
    expect(card()).toBeNull();
  });

  it('are neither shown nor asked for when the reader cannot accept them', async () => {
    await open(null, { canEdit: false, canAcceptUploads: false });
    http.expectNone(UPLOADS);
    expect(el.querySelector('app-waiting-uploads-card')).toBeNull();
    expect(records()).toHaveLength(2);
  });

  it.each([
    [403, 'diagnosis.medical_diagnoses.supervisor_only'],
    [404, 'diagnosis.students.not_found'],
  ])('stay unseen by someone whom the API refuses: %s', async (status, code) => {
    await open(null);
    http.expectOne(UPLOADS).flush({ code }, { status, statusText: 'Refused' });
    await render();
    expect(card()).toBeNull();
  });

  it('can be asked for again when they could not be loaded', async () => {
    await open(null);
    http.expectOne(UPLOADS).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry', card()!)!.click();
    http.expectOne(UPLOADS).flush([first]);
    await render();
    expect(rows()).toHaveLength(1);
  });

  it('offer to open the file and to accept it, and nothing else', async () => {
    await open([first]);
    expect(
      [...card()!.querySelectorAll('button, a')].map((b) =>
        b.textContent!.replace('clinic.pdf', '').trim(),
      ),
    ).toEqual(['diagnosis.files.download', 'diagnosis.uploads.accept.action']);
  });

  describe('opening the file', () => {
    it('asks the API only when its name is pressed, and saves it under that name', async () => {
      const urls = { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() };
      vi.stubGlobal('URL', Object.assign(URL, urls));
      const saved: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push(`${this.href} ${this.download}`);
      });
      try {
        await open([first]);
        http.expectNone(FILE);
        button('clinic.pdf', card()!)!.click();
        http.expectOne(FILE).flush(new Blob(['x'], { type: 'application/pdf' }));
        await render();
        expect(saved).toEqual(['blob:1 clinic.pdf']);
      } finally {
        click.mockRestore();
        vi.unstubAllGlobals();
      }
    });

    it('says when it is no longer within reach', async () => {
      await open([first]);
      button('clinic.pdf', card()!)!.click();
      http.expectOne(FILE).flush(new Blob(), { status: 404, statusText: 'Not Found' });
      await render();
      expect(card()!.textContent).toContain('diagnosis.errors.report_uploads.not_found');
    });
  });

  describe('accepting one', () => {
    const NEW = 'diagnosis.uploads.accept.new';
    const dialog = () => document.querySelector<HTMLElement>('app-accept-upload-dialog')!;
    const submit = () => dialog().querySelector<HTMLButtonElement>('[type=submit]')!.click();
    const choices = () => [...dialog().querySelectorAll<HTMLElement>('mat-radio-button')];

    async function openDialog(
      uploads: WaitingUpload[] = [first, second],
      answer: Partial<StudentDiagnosisPage> = {},
    ) {
      await open(uploads, answer);
      button('diagnosis.uploads.accept.action', rows()[0])!.click();
      await render();
    }

    async function choose(label: string) {
      choices()
        .find((c) => c.textContent!.includes(label))!
        .querySelector('input')!
        .click();
      await render();
    }

    /** Waits until the dialog has closed and the page shows what came of it. */
    async function closed() {
      await vi.waitFor(() => expect(document.querySelector('app-accept-upload-dialog')).toBeNull());
      await render();
    }

    async function chooseKind(kind: string) {
      dialog().querySelector<HTMLElement>('#accept-kind .mat-mdc-select-trigger')!.click();
      await render();
      [...document.querySelectorAll<HTMLElement>('#accept-kind-panel mat-option')]
        .find((o) => o.textContent!.includes(kind))!
        .click();
      await render();
    }

    /** Picks "Asthma", which has no sub-types, in the fields of a new medical diagnosis. */
    async function pickAsthma() {
      const asthma = { id: 'd3', code: 'D3', nameAr: 'الربو', nameEn: 'Asthma' };
      const search = dialog().querySelector<HTMLInputElement>('#medical-diagnosis')!;
      search.focus();
      search.value = 'الربو';
      search.dispatchEvent(new Event('input'));
      const lookup = await vi.waitFor(() => {
        const found = http.match(
          (r) => r.url.endsWith('/lookup') && r.params.get('search') === 'الربو',
        );
        expect(found).toHaveLength(1);
        return found[0];
      });
      lookup.flush([
        {
          ...asthma,
          type: 'catalog.medical_diagnosis',
          parentId: 'c1',
          sequence: 1,
          isActive: true,
          isEffectivelyActive: true,
        },
      ]);
      await render();
      document.querySelector<HTMLElement>('mat-option[data-code="D3"]')!.click();
      await render();
      http
        .expectOne('/api/v1/catalog/medical-diagnoses/d3')
        .flush({ ...asthma, ancestors: [], attributes: {} });
      await render();
    }

    function type(id: string, value: string) {
      const input = dialog().querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }

    it('puts it on a medical diagnosis the student has, as a report, and clears "report missing" there', async () => {
      await openDialog();
      expect(dialog().textContent).toContain('clinic.pdf');
      expect(dialog().querySelector('#accept-kind')!.textContent).toContain(
        'diagnosis.files.kinds.Report',
      );
      expect(choices()).toHaveLength(3);
      expect(dialog().querySelector('app-medical-diagnosis-fields')).toBeNull();
      await choose('التوحد');
      submit();
      const request = http.expectOne(ACCEPT);
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.get('If-Match')).toBe('"7"');
      expect(request.request.body).toEqual({
        kind: 'Report',
        medicalDiagnosisId: 'm1',
        newMedicalDiagnosis: null,
      });
      request.flush({ ...autism, report: 'OnFile', files: [report], version: 4 });
      await closed();
      expect(names()).toEqual(['التوحد', 'ضعف السمع']);
      expect(records()[0].textContent).toContain('clinic.pdf');
      expect(missing(records()[0])).toBe(false);
      expect(rows()).toHaveLength(1);
      expect(rows()[0].textContent).toContain('photo.jpg');
    });

    it('keeps "report missing" when the API still says so, for a file of another kind', async () => {
      await openDialog([first]);
      await chooseKind('Audiogram');
      await choose('التوحد');
      submit();
      const request = http.expectOne(ACCEPT);
      expect(request.request.body).toMatchObject({ kind: 'Audiogram', medicalDiagnosisId: 'm1' });
      request.flush({ ...autism, files: [{ ...report, kind: 'Audiogram' }], version: 4 });
      await closed();
      expect(missing(records()[0])).toBe(true);
      expect(card()).toBeNull();
    });

    it('can put it on a record that no longer applies', async () => {
      await openDialog();
      await choose('ضعف السمع');
      submit();
      expect(http.expectOne(ACCEPT).request.body).toMatchObject({ medicalDiagnosisId: 'm2' });
    });

    it('can put it on a new medical diagnosis, which then shows first', async () => {
      await openDialog([first]);
      await choose(NEW);
      await pickAsthma();
      type('medical-report-number', ' R-9 ');
      submit();
      const request = http.expectOne(ACCEPT);
      expect(request.request.body).toEqual({
        kind: 'Report',
        medicalDiagnosisId: null,
        newMedicalDiagnosis: {
          diagnosisId: 'd3',
          subtypeCode: null,
          severity: null,
          reportCode: null,
          diagnosedOn: null,
          bodyType: null,
          bodyName: null,
          professionalName: null,
          reportNumber: 'R-9',
          reportDate: null,
          recommendations: null,
          notes: null,
        },
      });
      request.flush({
        ...autism,
        id: 'm9',
        diagnosis: { id: 'd3', code: 'D3', nameAr: 'الربو', nameEn: 'Asthma' },
        report: 'OnFile',
        files: [report],
        version: 1,
      });
      await closed();
      expect(names()).toEqual(['الربو', 'التوحد', 'ضعف السمع']);
      expect(card()).toBeNull();
    });

    it('offers only a new one when the student has none', async () => {
      await openDialog([first], { medicalDiagnoses: [] });
      expect(choices()).toHaveLength(0);
      expect(dialog().querySelector('#medical-diagnosis')).toBeTruthy();
    });

    it('sends nothing before a medical diagnosis is chosen', async () => {
      await openDialog();
      submit();
      await render();
      http.expectNone(ACCEPT);
      expect(dialog().textContent).toContain('validation.required');
      await choose(NEW);
      submit();
      await render();
      http.expectNone(ACCEPT);
      expect(dialog().textContent).toContain('validation.required');
    });

    it('keeps what was filled in for a new one, and does not send it with one the student has', async () => {
      await openDialog();
      await choose(NEW);
      type('medical-notes', 'Kept');
      type('medical-report-date', '2999-01-01');
      await choose('التوحد');
      expect(dialog().querySelector<HTMLElement>('.new')!.hidden).toBe(true);
      await choose(NEW);
      expect(dialog().querySelector<HTMLElement>('.new')!.hidden).toBe(false);
      expect(dialog().querySelector<HTMLTextAreaElement>('#medical-notes')!.value).toBe('Kept');
      await choose('التوحد');
      submit();
      expect(http.expectOne(ACCEPT).request.body).toEqual({
        kind: 'Report',
        medicalDiagnosisId: 'm1',
        newMedicalDiagnosis: null,
      });
    });

    it.each(['medical_diagnoses.diagnosis_not_offered', 'report_uploads.choose_record'])(
      'says why the API refused the choice, and keeps the form: %s',
      async (code) => {
        await openDialog();
        await choose('التوحد');
        submit();
        http
          .expectOne(ACCEPT)
          .flush({ code: `diagnosis.${code}` }, { status: 400, statusText: 'Bad Request' });
        await render();
        expect(dialog().querySelector('[role=alert]')!.textContent).toContain(
          `diagnosis.errors.${code}`,
        );
        submit();
        http.expectOne(ACCEPT);
      },
    );

    it('shows a field error of the API at its field', async () => {
      await openDialog([first]);
      await choose(NEW);
      await pickAsthma();
      submit();
      http.expectOne(ACCEPT).flush(
        {
          code: 'validation.failed',
          errors: [{ field: 'newMedicalDiagnosis.reportNumber', code: 'validation.invalid' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await render();
      const field = dialog().querySelector('#medical-report-number')!.closest('app-form-field')!;
      expect(field.textContent).toContain('validation.invalid');
    });

    it.each([
      [409, 'diagnosis.report_uploads.already_accepted', 'errors.report_uploads.already_accepted'],
      [404, 'diagnosis.report_uploads.not_found', 'errors.report_uploads.not_found'],
      [409, 'common.concurrency_conflict', 'errors.concurrency_conflict'],
    ])('loads the page and the uploads again and says why: %s %s', async (status, code, key) => {
      await openDialog([first]);
      await choose('التوحد');
      submit();
      http.expectOne(ACCEPT).flush({ code }, { status, statusText: 'Refused' });
      const again = await vi.waitFor(() => http.expectOne(PAGE));
      again.flush({
        ...page,
        medicalDiagnoses: [{ ...autism, report: 'OnFile', files: [report] }],
      });
      http.expectOne(UPLOADS).flush([]);
      await render();
      expect(el.querySelector('[role=alert]')!.textContent).toContain(key);
      expect(card()).toBeNull();
      expect(records()[0].textContent).toContain('clinic.pdf');
    });

    it('takes the card away from someone who may no longer accept', async () => {
      await openDialog([first]);
      await choose('التوحد');
      submit();
      http
        .expectOne(ACCEPT)
        .flush(
          { code: 'diagnosis.medical_diagnoses.supervisor_only' },
          { status: 403, statusText: 'Forbidden' },
        );
      const again = await vi.waitFor(() => http.expectOne(PAGE));
      again.flush({ ...page, canEdit: false, canAdd: false, canAcceptUploads: false });
      await render();
      expect(el.querySelector('[role=alert]')!.textContent).toContain('supervisor_only');
      expect(card()).toBeNull();
    });
  });

  it('say on the record that the file came from the guardian: who sent it, who accepted it, and when', async () => {
    const scan = { ...report, id: 'f0', fileName: 'scan.pdf', guardianUpload: null };
    await open([], {
      medicalDiagnoses: [{ ...autism, report: 'OnFile', files: [scan, report] }],
    });
    const files = [...records()[0].querySelectorAll('app-medical-files li')];
    expect(files[0].textContent).not.toContain('diagnosis.files.fromGuardian');
    const lines = [...files[1].querySelectorAll('.muted')].map((l) => l.textContent!);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('diagnosis.files.kinds.Report');
    expect(lines[0]).toContain('diagnosis.files.fromGuardian');
    expect(lines[1]).toContain('نورة');
    expect(lines[1]).toContain('02/03/2026 11:00');
    expect(lines[2]).toContain('سارة');
    expect(lines[2]).toContain('05/03/2026 12:30');
  });
});
