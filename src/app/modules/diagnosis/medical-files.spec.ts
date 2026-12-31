import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, DEFINITION_TYPES, provideHttp, provideTheme } from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { expectFocusWaitsOn } from '@shared/testing';
import { MedicalDiagnosisItem, MedicalFile, StudentDiagnosisPage } from './data-access/models';
import { StudentDiagnosisPageView } from './feature-student-diagnosis/student-diagnosis-page';

const API = '/api/v1/diagnosis';
const PAGE = `${API}/students/s1/medical-diagnoses`;

const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
const scan: MedicalFile = {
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
const report: MedicalFile = { ...scan, id: 'f2', kind: 'Report', fileName: 'report.pdf' };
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
  medicalDiagnoses: [autism],
};

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A file of a given size without its bytes. */
function fileOf(name: string, type: string, size = 1024): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}
const pdf = (name = 'report.pdf', size?: number) => fileOf(name, 'application/pdf', size);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('the files of a medical diagnosis', () => {
  let http: HttpTestingController;
  let el: HTMLElement;
  let detect: () => void;

  async function render() {
    await settle();
    detect();
    await settle();
    detect();
  }

  async function open(answer: Partial<StudentDiagnosisPage> = {}) {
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
  }

  const openWith = (...medicalDiagnoses: MedicalDiagnosisItem[]) => open({ medicalDiagnoses });
  const records = () => [...el.querySelectorAll<HTMLElement>('app-medical-diagnosis-record')];
  const tags = (record: HTMLElement) =>
    [...record.querySelectorAll('app-tag')].map((t) => t.textContent!.trim());
  const files = (record = records()[0]) => [
    ...record.querySelectorAll<HTMLElement>('app-medical-files li'),
  ];
  const button = (key: string, root: ParentNode = el) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(key));

  function chooseFile(root: HTMLElement, id: string, file: File) {
    const picker = root.querySelector<HTMLInputElement>(`#${id}-file`)!;
    Object.defineProperty(picker, 'files', { value: [file], configurable: true });
    picker.dispatchEvent(new Event('change'));
  }

  /** The kinds a file can have, after opening the list. */
  async function kindOptions(root: HTMLElement, id: string) {
    root.querySelector<HTMLElement>(`#${id}-kind .mat-mdc-select-trigger`)!.click();
    await render();
    return [...document.querySelectorAll<HTMLElement>(`#${id}-kind-panel mat-option`)];
  }
  const kinds = async (root: HTMLElement, id: string) =>
    (await kindOptions(root, id)).map((o) => o.textContent!.trim());

  async function chooseKind(root: HTMLElement, id: string, label: string) {
    (await kindOptions(root, id)).find((o) => o.textContent!.includes(label))!.click();
    await render();
  }

  /** Waits until the dialog has closed and the page shows what came of it. */
  async function closed(selector: string) {
    await vi.waitFor(() => expect(document.querySelector(selector)).toBeNull());
    await render();
  }

  it('shows each file with its kind, its name, who attached it and when, oldest first', async () => {
    await openWith({ ...autism, report: 'OnFile', files: [scan, report] });
    expect(files().map((f) => f.querySelector('bdi')!.textContent)).toEqual([
      'hearing.pdf',
      'report.pdf',
    ]);
    const text = files()[0].textContent!;
    expect(text).toContain('diagnosis.files.kinds.Audiogram');
    expect(text).toContain('سارة');
    expect(text).toContain('03/02/2026 11:00');
  });

  it('marks a record "report missing" beside its state, until its report is on file', async () => {
    await openWith(
      autism,
      { ...autism, id: 'm2', files: [scan] },
      { ...autism, id: 'm3', report: 'OnFile', files: [report] },
      { ...autism, id: 'm4', report: 'NotRequired' },
      { ...autism, id: 'm5', state: 'NoLongerApplies' },
    );
    const missing = 'diagnosis.report.states.Missing';
    expect(records().map(tags)).toEqual([
      ['diagnosis.medical.states.Current', missing],
      ['diagnosis.medical.states.Current', missing],
      ['diagnosis.medical.states.Current'],
      ['diagnosis.medical.states.Current', 'diagnosis.report.states.NotRequired'],
      ['diagnosis.medical.states.NoLongerApplies', missing],
    ]);
  });

  it('shows no files and no file buttons to someone who may not list them, but still the mark', async () => {
    await open({
      canEdit: false,
      canAdd: false,
      canOpenFiles: false,
      medicalDiagnoses: [{ ...autism, files: null }],
    });
    expect(tags(records()[0])).toContain('diagnosis.report.states.Missing');
    expect(records()[0].textContent).not.toContain('diagnosis.files');
    expect(records()[0].querySelectorAll('button, a')).toHaveLength(0);
  });

  it('lets a care team specialist open and attach files, and do nothing else to a record', async () => {
    await open({ canEdit: false, medicalDiagnoses: [{ ...autism, files: [scan] }] });
    const offered = [...records()[0].querySelectorAll('button, a')].map((b) =>
      (b.querySelector('bdi') ?? b).textContent!.trim(),
    );
    expect(offered).toEqual(['diagnosis.files.attach', 'hearing.pdf']);
  });

  describe('opening a file', () => {
    const FILE = `${API}/medical-files/f1`;

    it('asks the API for the file when its name is pressed, and saves it under that name', async () => {
      const urls = { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() };
      vi.stubGlobal('URL', Object.assign(URL, urls));
      const saved: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push(`${this.href} ${this.download}`);
      });
      try {
        await openWith({ ...autism, files: [scan] });
        http.expectNone(FILE);
        button('hearing.pdf')!.click();
        const content = new Blob(['x'], { type: 'application/pdf' });
        http.expectOne(FILE).flush(content);
        await render();
        expect(urls.createObjectURL).toHaveBeenCalledWith(content);
        expect(saved).toEqual(['blob:1 hearing.pdf']);
        expect(button('hearing.pdf')!.disabled).toBe(false);
        expect(button('hearing.pdf')!.getAttribute('aria-disabled')).toBeNull();
      } finally {
        click.mockRestore();
        vi.unstubAllGlobals();
      }
    });

    it('says when the file is no longer within reach, with the focus still on its name', async () => {
      await openWith({ ...autism, files: [scan] });
      button('hearing.pdf')!.focus();
      button('hearing.pdf')!.click();
      await render();
      expectFocusWaitsOn('hearing.pdf');
      button('hearing.pdf')!.click();
      http.expectOne(FILE).flush(new Blob(), { status: 404, statusText: 'Not Found' });
      await render();
      expect(files()[0].parentElement!.parentElement!.textContent).toContain(
        'diagnosis.errors.medical_files.not_found',
      );
    });

    it('is not offered to someone who may only see the list', async () => {
      await open({
        canEdit: false,
        canAdd: false,
        canOpenFiles: false,
        medicalDiagnoses: [{ ...autism, files: [scan] }],
      });
      expect(files()[0].textContent).toContain('hearing.pdf');
      expect(records()[0].querySelectorAll('button, a')).toHaveLength(0);
    });
  });

  describe('who opened a file', () => {
    const OPENINGS = `${API}/medical-files/f1/openings`;
    const SHOW = 'common.files.openings.show';
    const dialog = () => document.querySelector('app-file-openings-dialog')!;

    it('shows a Supervisor who opened it and when, the newest first', async () => {
      await openWith({ ...autism, files: [scan] });
      button(SHOW)!.click();
      await render();
      http.expectOne(OPENINGS).flush([
        {
          openedBy: { id: 'u3', fullName: 'خالد', fullNameEn: null },
          openedAt: '2026-02-05T08:00:00Z',
        },
        { openedBy: sara, openedAt: '2026-02-04T08:00:00Z' },
      ]);
      await render();
      const shown = [...dialog().querySelectorAll('li')].map((li) => li.textContent!);
      expect(shown).toHaveLength(2);
      expect(shown[0]).toContain('خالد');
      expect(shown[0]).toContain('05/02/2026 11:00');
      expect(shown[1]).toContain('سارة');
      expect(dialog().textContent).toContain('hearing.pdf');
    });

    it('says when nobody has opened it yet, and can be tried again when it could not be loaded', async () => {
      await openWith({ ...autism, files: [scan] });
      button(SHOW)!.click();
      await render();
      http.expectOne(OPENINGS).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      button('common.retry', dialog())!.click();
      http.expectOne(OPENINGS).flush([]);
      await render();
      expect(dialog().textContent).toContain('common.files.openings.none');
    });

    it('is not offered to someone who opens files without being a Supervisor', async () => {
      await open({ canEdit: false, medicalDiagnoses: [{ ...autism, files: [scan] }] });
      expect(button('hearing.pdf')).toBeTruthy();
      expect(button(SHOW)).toBeUndefined();
    });
  });

  describe('attaching a file', () => {
    const FILES = `${API}/medical-diagnoses/m1/files`;
    const ATTACH = 'diagnosis.files.attach';
    const dialog = () => document.querySelector<HTMLElement>('app-attach-file-dialog')!;
    const submit = () => dialog().querySelector<HTMLButtonElement>('[type=submit]')!.click();

    async function openForm(record = autism) {
      await openWith(record);
      button(ATTACH)!.click();
      await render();
    }

    const choose = (file: File) => chooseFile(dialog(), 'attach', file);
    const kind = (label: string) => chooseKind(dialog(), 'attach', label);

    it('offers the eight kinds, and sends nothing without a file and a kind', async () => {
      await openForm();
      submit();
      await render();
      expect(dialog().textContent!.split('validation.required')).toHaveLength(3);

      choose(pdf());
      submit();
      await render();
      http.expectNone(FILES);
      expect(dialog().textContent!.split('validation.required')).toHaveLength(2);
      expect(await kinds(dialog(), 'attach')).toEqual([
        'diagnosis.files.kinds.Report',
        'diagnosis.files.kinds.AssessmentReport',
        'diagnosis.files.kinds.ScoreSheet',
        'diagnosis.files.kinds.Audiogram',
        'diagnosis.files.kinds.EyeReport',
        'diagnosis.files.kinds.GeneticTest',
        'diagnosis.files.kinds.Translation',
        'diagnosis.files.kinds.Other',
      ]);
    });

    it('clears "report missing" once a file of kind "report" is attached, and not with another kind', async () => {
      await openForm();
      choose(pdf('hearing.pdf'));
      await kind('Audiogram');
      submit();
      const first = http.expectOne(FILES);
      expect(first.request.method).toBe('POST');
      const body = first.request.body as FormData;
      expect([...body.keys()]).toEqual(['file', 'kind']);
      expect((body.get('file') as File).name).toBe('hearing.pdf');
      expect(body.get('kind')).toBe('Audiogram');
      first.flush({ ...autism, files: [scan] }, { status: 201, statusText: 'Created' });
      await closed('app-attach-file-dialog');
      expect(files()).toHaveLength(1);
      expect(tags(records()[0])).toEqual([
        'diagnosis.medical.states.Current',
        'diagnosis.report.states.Missing',
      ]);

      button(ATTACH)!.click();
      await render();
      choose(pdf());
      await kind('.Report');
      submit();
      http
        .expectOne(FILES)
        .flush(
          { ...autism, report: 'OnFile', files: [scan, report] },
          { status: 201, statusText: 'Created' },
        );
      await closed('app-attach-file-dialog');
      expect(files()).toHaveLength(2);
      expect(tags(records()[0])).toEqual(['diagnosis.medical.states.Current']);
    });

    it.each([
      ['a Word file', fileOf('a.docx', ''), 'Other', 'file_type'],
      ['a GIF', fileOf('a.gif', 'image/gif'), 'Other', 'file_type'],
      ['an Excel file as a report', fileOf('a.xlsx', XLSX), '.Report', 'excel_only'],
      ['a PDF of 10 MB and one byte', pdf('a.pdf', 10_485_761), '.Report', 'file_too_large'],
    ])('refuses %s before it is sent', async (_, file, as, code) => {
      await openForm();
      choose(file);
      await kind(as);
      submit();
      await render();
      http.expectNone(FILES);
      expect(dialog().textContent).toContain(`diagnosis.errors.medical_files.${code}`);
    });

    it.each([
      ['a PDF of exactly 10 MB', pdf('a.pdf', 10_485_760), '.Report'],
      ['a JPG', fileOf('a.jpg', 'image/jpeg'), 'EyeReport'],
      ['a PNG', fileOf('a.png', 'image/png'), 'ScoreSheet'],
      ['an Excel file as an assessment report', fileOf('a.xlsx', XLSX), 'AssessmentReport'],
    ])('sends %s', async (_, file, as) => {
      await openForm();
      choose(file);
      await kind(as);
      submit();
      expect((http.expectOne(FILES).request.body as FormData).get('file')).toBeInstanceOf(File);
    });

    it('takes an Excel file once its kind is changed to "assessment report"', async () => {
      await openForm();
      choose(fileOf('a.xlsx', XLSX));
      await kind('Other');
      expect(dialog().textContent).toContain('diagnosis.errors.medical_files.excel_only');
      await kind('AssessmentReport');
      expect(dialog().textContent).not.toContain('diagnosis.errors.medical_files.excel_only');
      submit();
      http.expectOne(FILES);
    });

    it('says why the API refused the file, and keeps what was filled in', async () => {
      await openForm();
      choose(pdf());
      await kind('.Report');
      submit();
      http
        .expectOne(FILES)
        .flush(
          { code: 'diagnosis.medical_files.file_type' },
          { status: 400, statusText: 'Bad Request' },
        );
      await render();
      expect(dialog().querySelector('[role=alert]')!.textContent).toContain(
        'diagnosis.errors.medical_files.file_type',
      );
      expect(dialog().textContent).toContain('report.pdf');
      submit();
      http.expectOne(FILES);
    });

    it('is also possible on a record that no longer applies', async () => {
      await openForm({ ...autism, state: 'NoLongerApplies' });
      expect(dialog()).toBeTruthy();
    });

    it('is not offered to someone who may only open the files', async () => {
      await open({
        canAdd: false,
        canEdit: false,
        medicalDiagnoses: [{ ...autism, files: [scan] }],
      });
      expect(button('hearing.pdf')).toBeTruthy();
      expect(button(ATTACH)).toBeUndefined();
    });

    it('closes and loads the page again for someone who may no longer change it', async () => {
      await openForm();
      choose(pdf());
      await kind('.Report');
      submit();
      http
        .expectOne(FILES)
        .flush(
          { code: 'diagnosis.medical_diagnoses.supervisor_only' },
          { status: 403, statusText: 'Forbidden' },
        );
      const again = await vi.waitFor(() => http.expectOne(PAGE));
      again.flush({ ...page, canAdd: false, canEdit: false });
      await render();
      expect(el.querySelector('[role=alert]')!.textContent).toContain(
        'diagnosis.errors.medical_diagnoses.supervisor_only',
      );
      expect(button(ATTACH)).toBeUndefined();
    });
  });

  describe('what is expected of a missing report', () => {
    const EXPECT = `${API}/medical-diagnoses/m1/report-expectation`;
    const SET = 'diagnosis.report.expected.set';
    const CHANGE = 'diagnosis.report.expected.change';
    const REMOVE = 'diagnosis.report.expected.remove';
    const NOT_REQUIRED = 'diagnosis.report.notRequired.action';
    const REQUIRE = 'diagnosis.report.notRequired.undo';
    const date = () => el.querySelector<HTMLInputElement>('#report-expected-m1')!;
    const save = () => button('common.save')!.click();

    function fill(value: string) {
      date().value = value;
      date().dispatchEvent(new Event('input'));
    }

    it('is a date that a Supervisor sets, sees and takes back', async () => {
      await openWith(autism);
      button(SET)!.click();
      await render();
      fill('2999-05-06');
      save();
      const set = http.expectOne(EXPECT);
      expect(set.request.method).toBe('PUT');
      expect(set.request.headers.get('If-Match')).toBe('"3"');
      expect(set.request.body).toEqual({ expectedOn: '2999-05-06', notRequired: false });
      set.flush({ ...autism, reportExpectedOn: '2999-05-06', version: 4 });
      await render();
      expect(date()).toBeNull();
      expect(records()[0].textContent).toContain('06/05/2999');
      expect(tags(records()[0])).toContain('diagnosis.report.states.Missing');
      expect(button(CHANGE)).toBeTruthy();

      button(REMOVE)!.click();
      const removed = http.expectOne(EXPECT);
      expect(removed.request.headers.get('If-Match')).toBe('"4"');
      expect(removed.request.body).toEqual({ expectedOn: null, notRequired: false });
      removed.flush({ ...autism, version: 5 });
      await render();
      expect(records()[0].textContent).not.toContain('06/05/2999');
      expect(button(SET)).toBeTruthy();
    });

    it('can be that the report is not required, and that can be taken back', async () => {
      await openWith({ ...autism, reportExpectedOn: '2999-05-06' });
      button(NOT_REQUIRED)!.click();
      const request = http.expectOne(EXPECT);
      expect(request.request.body).toEqual({ expectedOn: null, notRequired: true });
      request.flush({ ...autism, report: 'NotRequired', version: 4 });
      await render();
      expect(tags(records()[0])).toEqual([
        'diagnosis.medical.states.Current',
        'diagnosis.report.states.NotRequired',
      ]);
      expect(button(SET)).toBeUndefined();

      button(REQUIRE)!.click();
      const back = http.expectOne(EXPECT);
      expect(back.request.body).toEqual({ expectedOn: null, notRequired: false });
      back.flush({ ...autism, version: 5 });
      await render();
      expect(tags(records()[0])).toContain('diagnosis.report.states.Missing');
    });

    it('keeps the focus while its buttons and its form take turns', async () => {
      await openWith(autism);
      const press = async (key: string) => {
        button(key)!.focus();
        button(key)!.click();
        await render();
      };
      const answer = async (change: Partial<MedicalDiagnosisItem>) => {
        http.expectOne(EXPECT).flush({ ...autism, ...change });
        await render();
      };
      await press(SET);
      expect(document.activeElement).toBe(date());
      await press('common.cancel');
      expect(document.activeElement).toBe(button(SET));

      await press(SET);
      fill('2999-05-06');
      // With the Enter key, so that the focus is still in the field.
      el.querySelector('app-report-expectation form')!.dispatchEvent(new Event('submit'));
      await answer({ reportExpectedOn: '2999-05-06' });
      expect(document.activeElement).toBe(button(CHANGE));

      await press(REMOVE);
      expectFocusWaitsOn(REMOVE);
      await answer({});
      expect(document.activeElement).toBe(button(SET));

      await press(NOT_REQUIRED);
      expectFocusWaitsOn(NOT_REQUIRED);
      await answer({ report: 'NotRequired' });
      expect(document.activeElement).toBe(button(REQUIRE));
      await press(REQUIRE);
      expectFocusWaitsOn(REQUIRE);
      await answer({});
      expect(document.activeElement).toBe(button(SET));
    });

    it('keeps the focus in its own record beside another one', async () => {
      const dated = { ...autism, reportExpectedOn: '2999-05-06' };
      await openWith({ ...dated, id: 'm0' }, dated);
      const remove = button(REMOVE, records()[1])!;
      remove.focus();
      remove.click();
      http.expectOne(EXPECT).flush(autism);
      await render();
      expect(document.activeElement).toBe(button(SET, records()[1]));
    });

    it('takes today or a later date, and no earlier one', async () => {
      vi.useFakeTimers({ now: new Date('2026-01-01T22:00:00Z'), toFake: ['Date'] });
      try {
        await openWith(autism);
        button(SET)!.click();
        await render();
        save();
        await render();
        expect(el.textContent).toContain('validation.required');
        // It is already the 2nd in Riyadh.
        fill('2026-01-01');
        save();
        await render();
        http.expectNone(EXPECT);
        expect(el.textContent).toContain('diagnosis.errors.past_date');
        fill('2026-01-02');
        save();
        expect(http.expectOne(EXPECT).request.body).toMatchObject({ expectedOn: '2026-01-02' });
      } finally {
        vi.useRealTimers();
      }
    });

    it('has nothing to set once the report is on file', async () => {
      await openWith({ ...autism, report: 'OnFile', files: [report] });
      for (const key of [SET, CHANGE, REMOVE, NOT_REQUIRED, REQUIRE]) {
        expect(button(key)).toBeUndefined();
      }
    });

    it('is neither set nor shown on a record that no longer applies, where a file can still be attached', async () => {
      const old: MedicalDiagnosisItem = { ...autism, state: 'NoLongerApplies' };
      await openWith(
        { ...old, reportExpectedOn: '2999-05-06' },
        { ...old, id: 'm2', report: 'NotRequired' },
      );
      for (const key of [SET, CHANGE, REMOVE, NOT_REQUIRED, REQUIRE]) {
        expect(button(key)).toBeUndefined();
      }
      expect(el.textContent).not.toContain('06/05/2999');
      for (const record of records()) {
        expect(button('diagnosis.files.attach', record)).toBeTruthy();
      }
    });

    it('is only read by someone who is not a Supervisor', async () => {
      await open({
        canEdit: false,
        medicalDiagnoses: [{ ...autism, reportExpectedOn: '2999-05-06' }],
      });
      expect(records()[0].textContent).toContain('06/05/2999');
      for (const key of [SET, CHANGE, REMOVE, NOT_REQUIRED]) expect(button(key)).toBeUndefined();
    });

    it.each([
      ['diagnosis.medical_diagnoses.report_on_file', 'errors.medical_diagnoses.report_on_file'],
      ['common.concurrency_conflict', 'errors.concurrency_conflict'],
    ])('loads the page again and says why when the API answers %s', async (code, key) => {
      await openWith(autism);
      button(NOT_REQUIRED)!.click();
      http.expectOne(EXPECT).flush({ code }, { status: 409, statusText: 'Conflict' });
      http
        .expectOne(PAGE)
        .flush({ ...page, medicalDiagnoses: [{ ...autism, report: 'OnFile', files: [report] }] });
      await render();
      expect(el.querySelector('[role=alert]')!.textContent).toContain(key);
      expect(button(NOT_REQUIRED)).toBeUndefined();
    });
  });

  describe('adding a medical diagnosis with its files', () => {
    const FILES = `${API}/medical-diagnoses/m9/files`;
    const ADD_FILE = 'diagnosis.files.add';
    const asthma: MedicalDiagnosisItem = {
      ...autism,
      id: 'm9',
      diagnosis: { id: 'd3', code: 'D3', nameAr: 'الربو', nameEn: 'Asthma' },
    };
    const dialog = () => document.querySelector<HTMLElement>('app-add-medical-diagnosis-dialog')!;
    const submit = () => dialog().querySelector<HTMLButtonElement>('[type=submit]')!.click();
    const created = { status: 201, statusText: 'Created' };

    /** Opens the form and picks the diagnosis, the only required field. */
    async function openForm() {
      await open();
      button('diagnosis.medical.add')!.click();
      await render();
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
          ...asthma.diagnosis,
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
        .flush({ ...asthma.diagnosis, ancestors: [], attributes: {} });
      await render();
    }

    async function addFile(index: number, file: File, kind: string) {
      button(ADD_FILE, dialog())!.click();
      await render();
      chooseFile(dialog(), `medical-file-${index}`, file);
      await chooseKind(dialog(), `medical-file-${index}`, kind);
    }

    it('attaches them one by one after the record is saved', async () => {
      await openForm();
      await addFile(0, pdf('hearing.pdf'), 'Audiogram');
      await addFile(1, pdf('report.pdf'), '.Report');
      submit();
      const save = http.expectOne(PAGE);
      expect(save.request.body).not.toHaveProperty('files');
      http.expectNone(FILES);
      save.flush(asthma, created);

      const first = http.expectOne(FILES);
      expect((first.request.body as FormData).get('kind')).toBe('Audiogram');
      await render();
      expect(dialog().textContent).toContain('diagnosis.files.attaching');
      first.flush({ ...asthma, files: [scan] }, created);
      const second = http.expectOne(FILES);
      expect((second.request.body as FormData).get('kind')).toBe('Report');
      second.flush({ ...asthma, report: 'OnFile', files: [scan, report] }, created);
      await closed('app-add-medical-diagnosis-dialog');
      expect(records()).toHaveLength(2);
      expect(files(records()[0])).toHaveLength(2);
      expect(el.querySelector('[role=alert]')).toBeNull();
    });

    it('does not save while a file has no kind, until that file is removed', async () => {
      await openForm();
      button(ADD_FILE, dialog())!.click();
      await render();
      chooseFile(dialog(), 'medical-file-0', pdf());
      submit();
      await render();
      http.expectNone(PAGE);
      expect(dialog().textContent).toContain('validation.required');
      button('common.remove', dialog())!.click();
      await render();
      submit();
      http.expectOne(PAGE).flush(asthma, created);
      await closed('app-add-medical-diagnosis-dialog');
      expect(records()).toHaveLength(2);
    });

    it('gives the focus of a removed file to the next one, and after the last one to "Add"', async () => {
      await openForm();
      button(ADD_FILE, dialog())!.click();
      button(ADD_FILE, dialog())!.click();
      await render();
      const press = async () => {
        const remove = button('common.remove', dialog())!;
        remove.focus();
        remove.click();
        await render();
      };
      await press();
      expect(document.activeElement).toBe(button('common.remove', dialog()));
      await press();
      expect(document.activeElement).toBe(button(ADD_FILE, dialog()));
    });

    it('gives the focus to the title of the page when the files that failed are closed', async () => {
      await openForm();
      await addFile(0, pdf('broken.pdf'), '.Report');
      submit();
      http.expectOne(PAGE).flush(asthma, created);
      http
        .expectOne(FILES)
        .flush(
          { code: 'diagnosis.medical_files.file_type' },
          { status: 400, statusText: 'Bad Request' },
        );
      await closed('app-add-medical-diagnosis-dialog');
      const close = button('common.close', el.querySelector('[role=alert]')!)!;
      close.focus();
      close.click();
      await render();
      expect(close.isConnected).toBe(false);
      expect(document.activeElement).toBe(el.querySelector('app-page-header h1'));
    });

    it('keeps the record when a file fails, says which one, and lets it be attached again', async () => {
      await openForm();
      await addFile(0, pdf('broken.pdf'), '.Report');
      await addFile(1, pdf('hearing.pdf'), 'Audiogram');
      submit();
      http.expectOne(PAGE).flush(asthma, created);
      http
        .expectOne(FILES)
        .flush(
          { code: 'diagnosis.medical_files.file_type' },
          { status: 400, statusText: 'Bad Request' },
        );
      http.expectOne(FILES).flush({ ...asthma, files: [scan] }, created);
      await closed('app-add-medical-diagnosis-dialog');
      expect(records()).toHaveLength(2);
      expect(files(records()[0])).toHaveLength(1);
      const alert = () => el.querySelector('[role=alert]');
      expect(alert()!.textContent).toContain('diagnosis.files.failed');
      expect(alert()!.textContent).toContain('broken.pdf');
      expect(alert()!.textContent).toContain('diagnosis.errors.medical_files.file_type');
      expect(alert()!.textContent).not.toContain('hearing.pdf');

      button('diagnosis.files.attach', records()[0])!.click();
      await render();
      const again = document.querySelector<HTMLElement>('app-attach-file-dialog')!;
      chooseFile(again, 'attach', pdf('broken.pdf'));
      await chooseKind(again, 'attach', '.Report');
      again.querySelector<HTMLButtonElement>('[type=submit]')!.click();
      http.expectOne(FILES).flush({ ...asthma, report: 'OnFile', files: [scan, report] }, created);
      await closed('app-attach-file-dialog');
      expect(files(records()[0])).toHaveLength(2);
      expect(alert()).toBeNull();
    });
  });
});
