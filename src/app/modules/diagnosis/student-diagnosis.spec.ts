import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, DEFINITION_TYPES, provideHttp, provideTheme } from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { ConfirmOptions, ConfirmService, DefinitionDetails, DefinitionSummary } from '@shared';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { MedicalDiagnosisItem, StudentDiagnosisPage, StudentFacts } from './data-access/models';
import { diagnosisRoutes } from './diagnosis.routes';
import { diagnosis as educational, motor } from './testing/sections';

const API = '/api/v1/diagnosis';
const PAGE = `${API}/students/s1/medical-diagnoses`;

const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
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

const CATALOG = '/api/v1/catalog/medical-diagnoses';
const entry = (id: string, nameAr: string, type = 'medical_diagnosis'): DefinitionSummary => ({
  id,
  type: `catalog.${type}`,
  code: id.toUpperCase(),
  nameAr,
  nameEn: id,
  parentId: null,
  sequence: 1,
  isActive: true,
  isEffectivelyActive: true,
});
const inCatalog = (
  summary: DefinitionSummary,
  category: string,
  subtypes?: object[],
): DefinitionDetails => ({
  ...summary,
  descriptionAr: null,
  descriptionEn: null,
  ancestors: [entry('c1', category, 'medical_category')],
  attributes: subtypes ? { subtypes } : {},
  references: {},
  links: {},
  reviewedAt: null,
  reviewedBy: null,
  reviewedByName: null,
  reviewedByNameEn: null,
  revision: 1,
  createdAt: '2026-01-01T00:00:00Z',
  createdBy: null,
  version: 1,
});
const autismEntry = inCatalog(entry('d1', 'التوحد'), 'نمائي', [
  { code: 'WITH_ID', nameAr: 'مع إعاقة ذهنية', nameEn: 'With ID' },
]);
const hearingEntry = inCatalog(entry('d2', 'ضعف السمع'), 'حسي', [
  { code: 'CONDUCTIVE', nameAr: 'توصيلي', nameEn: 'Conductive' },
]);
const asthmaEntry = inCatalog(entry('d3', 'الربو'), 'صحي');

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("a student's diagnosis page", () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let confirmed: boolean;
  let asked: ConfirmOptions[];

  /** Opens the page of student s1. Being allowed to see it is the API's decision, so the user has no permission. */
  async function open(answer: StudentDiagnosisPage | null = page) {
    confirmed = true;
    asked = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [{ path: 'diagnosis', children: diagnosisRoutes }],
          withComponentInputBinding(),
        ),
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
        {
          provide: ConfirmService,
          useValue: {
            ask: (options: ConfirmOptions) => (asked.push(options), Promise.resolve(confirmed)),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/diagnosis/students/s1');
    await render();
    if (answer) {
      http.expectOne(PAGE).flush(answer);
      await render();
    }
  }

  async function render() {
    await settle();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
  }

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const records = () => [...el().querySelectorAll<HTMLElement>('app-medical-diagnosis-record')];
  const button = (key: string, root: HTMLElement = el()) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(key));

  it('shows the student-level facts once, then the medical diagnoses in the order of the API', async () => {
    await open({
      ...page,
      facts: {
        noorCategory: 'Autism spectrum',
        disabilityCardNumber: 'DC-77',
        disabilityCardExpiry: '2027-05-06',
        updatedBy: sara,
        updatedAt: '2026-02-02T08:00:00Z',
        version: 5,
      },
      medicalDiagnoses: [
        { ...autism, id: 'm2', diagnosis: { ...autism.diagnosis, nameAr: 'الربو' } },
        autism,
      ],
    });
    const facts = el().querySelector('app-student-facts-card')!;
    expect(facts.textContent).toContain('Autism spectrum');
    expect(facts.textContent).toContain('DC-77');
    expect(facts.textContent).toContain('06/05/2027');
    expect(facts.textContent).toContain('سارة');
    expect(el().textContent!.split('DC-77')).toHaveLength(2);
    expect(
      facts.compareDocumentPosition(records()[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(records().map((r) => r.querySelector('h3')!.textContent!.trim())).toEqual([
      'الربو',
      'التوحد',
    ]);
  });

  it('shows the state of a medical diagnosis, its category, who entered it and when', async () => {
    await open();
    const text = records()[0].textContent!;
    expect(text).toContain('diagnosis.medical.states.Current');
    expect(text).toContain('نمائي');
    expect(text).toContain('سارة');
    expect(text).toContain('01/02/2026 11:00');
  });

  it('shows what the outside report says, as it was recorded', async () => {
    await open({
      ...page,
      medicalDiagnoses: [
        {
          ...autism,
          subtype: { code: 'WITH_ID', nameAr: 'مع إعاقة ذهنية', nameEn: 'With ID' },
          severity: 'Moderate',
          reportCode: 'F84.0',
          diagnosedOn: '2025-12-01',
          bodyType: 'GovernmentHospital',
          bodyName: 'King Fahad',
          professionalName: 'Dr. Noura',
          reportNumber: 'R-9',
          reportDate: '2025-12-03',
          recommendations: 'Speech therapy',
          notes: 'Seen twice',
        },
      ],
    });
    const text = records()[0].textContent!;
    for (const shown of [
      'مع إعاقة ذهنية',
      'diagnosis.medical.severities.Moderate',
      'F84.0',
      '01/12/2025',
      'diagnosis.medical.bodyTypes.GovernmentHospital',
      'King Fahad',
      'Dr. Noura',
      'R-9',
      '03/12/2025',
      'Speech therapy',
      'Seen twice',
    ]) {
      expect(text).toContain(shown);
    }
  });

  it('is read only for someone who may not change it', async () => {
    await open({ ...page, canEdit: false, canAdd: false });
    expect(records()).toHaveLength(1);
    expect(el().querySelectorAll('.content button')).toHaveLength(0);
  });

  it("links to the student's IEPs for whoever reads the page, and for nobody else", async () => {
    await open({ ...page, canEdit: false, canAdd: false });
    const link = () => el().querySelector('app-page-header [actions] a');
    expect(link()!.getAttribute('href')).toBe('/iep/students/s1');
    expect(link()!.textContent).toContain('diagnosis.studentPage.iep');
    TestBed.resetTestingModule();
    await open(null);
    http.expectOne(PAGE).flush(null, { status: 404, statusText: 'Not Found' });
    await render();
    expect(link()).toBeNull();
  });

  it('says when there is no medical diagnosis yet', async () => {
    await open({ ...page, medicalDiagnoses: [] });
    expect(el().textContent).toContain('diagnosis.medical.empty');
  });

  it('shows nothing of a student who is out of reach', async () => {
    await open(null);
    expect(el().querySelector('[role=status]')!.textContent).toContain('common.loading');
    http
      .expectOne(PAGE)
      .flush({ code: 'diagnosis.students.not_found' }, { status: 404, statusText: 'Not Found' });
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.students.not_found',
    );
    expect(el().querySelector('app-student-facts-card')).toBeNull();
    expect(button('diagnosis.medical.add')).toBeUndefined();
  });

  it('can be tried again when it could not be loaded', async () => {
    await open(null);
    http.expectOne(PAGE).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry')!.click();
    await render();
    http.expectOne(PAGE).flush(page);
    await render();
    expect(records()).toHaveLength(1);
  });

  describe('changing the student-level facts', () => {
    const FACTS = `${API}/students/s1/facts`;
    const saved: StudentFacts = {
      noorCategory: 'Autism spectrum',
      disabilityCardNumber: 'DC-77',
      disabilityCardExpiry: '2027-05-06',
      updatedBy: sara,
      updatedAt: '2026-02-02T08:00:00Z',
      version: 5,
    };
    const card = () => el().querySelector<HTMLElement>('app-student-facts-card')!;
    const input = (id: string) => card().querySelector<HTMLInputElement>(`#${id}`)!;
    const submit = () => card().querySelector<HTMLButtonElement>('[type=submit]')!.click();

    function type(id: string, value: string) {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
    }

    async function edit() {
      button('definitions.actions.edit', card())!.click();
      await render();
    }

    it('saves them for the first time without a version, and shows them', async () => {
      await open();
      await edit();
      expect([...card().querySelectorAll('label')].map((l) => l.htmlFor)).toEqual([
        'facts-noor-category',
        'facts-card-number',
        'facts-card-expiry',
      ]);
      type('facts-noor-category', ' Autism spectrum ');
      type('facts-card-expiry', '2027-05-06');
      button('common.save', card())!.focus();
      submit();
      const request = http.expectOne(FACTS);
      expect(request.request.method).toBe('PUT');
      expect(request.request.headers.has('If-Match')).toBe(false);
      expect(request.request.body).toEqual({
        noorCategory: 'Autism spectrum',
        disabilityCardNumber: null,
        disabilityCardExpiry: '2027-05-06',
      });
      request.flush(saved);
      await render();
      expect(card().querySelector('form')).toBeNull();
      expect(card().textContent).toContain('DC-77');
      expect(card().textContent).toContain('سارة');
      expectFocusOn('definitions.actions.edit');
    });

    it('sends the version it changes, and can clear a fact', async () => {
      await open({ ...page, facts: saved });
      await edit();
      expect(input('facts-noor-category').value).toBe('Autism spectrum');
      type('facts-card-number', '');
      submit();
      const request = http.expectOne(FACTS);
      expect(request.request.headers.get('If-Match')).toBe('"5"');
      expect(request.request.body).toEqual({
        noorCategory: 'Autism spectrum',
        disabilityCardNumber: null,
        disabilityCardExpiry: '2027-05-06',
      });
    });

    it('keeps the saved facts when the change is cancelled', async () => {
      await open({ ...page, facts: saved });
      await edit();
      type('facts-card-number', 'Other');
      button('common.cancel', card())!.click();
      await render();
      expect(card().textContent).toContain('DC-77');
      await edit();
      expect(input('facts-card-number').value).toBe('DC-77');
    });

    it('refuses more than 200 characters for the Noor category and 50 for the card number', async () => {
      await open();
      await edit();
      type('facts-noor-category', 'a'.repeat(201));
      type('facts-card-number', '1'.repeat(51));
      submit();
      await render();
      http.expectNone(FACTS);
      expect(card().textContent!.split('validation.max_length')).toHaveLength(3);
    });

    it('shows the latest facts and why, when someone else changed them meanwhile', async () => {
      await open({ ...page, facts: saved });
      await edit();
      type('facts-card-number', 'Mine');
      submit();
      http
        .expectOne(FACTS)
        .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
      http
        .expectOne(PAGE)
        .flush({ ...page, facts: { ...saved, disabilityCardNumber: 'Theirs', version: 6 } });
      await render();
      expect(el().querySelector('[role=alert]')!.textContent).toContain('concurrency_conflict');
      expect(card().querySelector('form')).toBeNull();
      expect(card().textContent).toContain('Theirs');
    });
  });

  describe('marking a medical diagnosis "no longer applies"', () => {
    const MARK = `${API}/medical-diagnoses/m1/no-longer-applies`;
    const NO_LONGER = 'diagnosis.medical.noLongerApplies.action';
    const older: MedicalDiagnosisItem = {
      ...autism,
      state: 'NoLongerApplies',
      noLongerAppliesBy: { id: 'u2', fullName: 'منى', fullNameEn: null },
      noLongerAppliesAt: '2026-03-01T08:00:00Z',
      version: 4,
    };

    it('asks first, then keeps the record in its place with its new state', async () => {
      const newer = { ...autism, id: 'm2', diagnosis: { ...autism.diagnosis, nameAr: 'الربو' } };
      await open({ ...page, medicalDiagnoses: [newer, autism] });
      confirmed = false;
      button(NO_LONGER, records()[1])!.click();
      await render();
      http.expectNone(MARK);

      confirmed = true;
      button(NO_LONGER, records()[1])!.click();
      await render();
      expect(asked).toHaveLength(2);
      expect(asked[1].params).toEqual({ name: 'التوحد' });
      const request = http.expectOne(MARK);
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.get('If-Match')).toBe('"3"');
      request.flush(older);
      await render();
      expect(records().map((r) => r.querySelector('h3')!.textContent)).toEqual(['الربو', 'التوحد']);
      expect(records()[1].textContent).toContain('diagnosis.medical.states.NoLongerApplies');
      expect(records()[1].textContent).toContain('منى');
      expect(records()[1].textContent).toContain('01/03/2026 11:00');
      expect(button(NO_LONGER, records()[1])).toBeUndefined();
      expect(button(NO_LONGER, records()[0])).toBeTruthy();
    });

    it('gives the focus to the next Current record, and after the last one to "Add"', async () => {
      const second = { ...autism, id: 'm2' };
      await open({ ...page, medicalDiagnoses: [autism, second] });
      const mark = async (record: MedicalDiagnosisItem) => {
        button(NO_LONGER)!.focus();
        button(NO_LONGER)!.click();
        await render();
        expectFocusWaitsOn(NO_LONGER);
        http
          .expectOne(`${API}/medical-diagnoses/${record.id}/no-longer-applies`)
          .flush({ ...older, id: record.id });
        await render();
      };
      await mark(autism);
      expect(records()[1].contains(expectFocusOn(NO_LONGER))).toBe(true);
      await mark(second);
      expectFocusOn('diagnosis.medical.add');
    });

    it('is offered on a Current record only, and nothing edits or deletes a record', async () => {
      await open({ ...page, medicalDiagnoses: [autism, { ...older, id: 'm2' }] });
      expect(
        records().map((r) =>
          [...r.querySelectorAll('button, a')].map((b) => b.textContent!.trim()),
        ),
      ).toEqual([
        [
          NO_LONGER,
          'diagnosis.report.expected.set',
          'diagnosis.report.notRequired.action',
          'diagnosis.files.attach',
        ],
        ['diagnosis.files.attach'],
      ]);
    });

    it.each([
      [
        409,
        'diagnosis.medical_diagnoses.already_no_longer_applies',
        'diagnosis.errors.medical_diagnoses.already_no_longer_applies',
      ],
      [409, 'common.concurrency_conflict', 'definitions.errors.concurrency_conflict'],
      [
        403,
        'diagnosis.medical_diagnoses.supervisor_only',
        'diagnosis.errors.medical_diagnoses.supervisor_only',
      ],
    ])(
      'says why and loads the page again when the API answers %s %s',
      async (status, code, key) => {
        await open();
        button(NO_LONGER)!.click();
        await render();
        http.expectOne(MARK).flush({ code }, { status, statusText: 'Refused' });
        http.expectOne(PAGE).flush({ ...page, medicalDiagnoses: [older] });
        await render();
        expect(el().querySelector('[role=alert]')!.textContent).toContain(key);
        expect(button(NO_LONGER)).toBeUndefined();
      },
    );

    it('says on the card why the API refused, until it is tried again', async () => {
      await open();
      const alert = () => el().querySelector('app-medical-diagnoses-card [role=alert]');
      button(NO_LONGER)!.click();
      await render();
      http
        .expectOne(MARK)
        .flush(
          { code: 'diagnosis.students.student_left' },
          { status: 409, statusText: 'Conflict' },
        );
      await render();
      expect(alert()!.textContent).toContain('diagnosis.errors.students.student_left');
      http.expectNone(PAGE);
      button(NO_LONGER)!.click();
      await render();
      expect(alert()).toBeNull();
    });

    it('can be tried again when the API could not be reached', async () => {
      await open();
      button(NO_LONGER)!.click();
      await render();
      http.expectOne(MARK).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      http.expectNone(PAGE);
      button(NO_LONGER)!.click();
      await render();
      http.expectOne(MARK).flush(older);
    });
  });

  describe('adding a medical diagnosis', () => {
    const dialog = () => document.querySelector<HTMLElement>('app-add-medical-diagnosis-dialog')!;
    const text = () => dialog().textContent!;
    const field = <T extends HTMLElement = HTMLInputElement>(id: string) =>
      dialog().querySelector<T>(`#${id}`)!;
    const submit = () => dialog().querySelector<HTMLButtonElement>('[type=submit]')!.click();

    function type(id: string, value: string) {
      field(id).value = value;
      field(id).dispatchEvent(new Event('input'));
    }

    async function openForm() {
      await open();
      button('diagnosis.medical.add')!.click();
      await render();
    }

    /** Searches the catalog for a diagnosis and picks it. `answer: false` leaves its details unanswered. */
    async function pick(chosen: DefinitionDetails, answer = true) {
      field('medical-diagnosis').focus();
      type('medical-diagnosis', chosen.nameAr);
      const lookup = await vi.waitFor(() => {
        const found = http.match(
          (r) => r.url === `${CATALOG}/lookup` && r.params.get('search') === chosen.nameAr,
        );
        expect(found).toHaveLength(1);
        return found[0];
      });
      expect(lookup.request.params.has('includeInactive')).toBe(false);
      lookup.flush([entry(chosen.id, chosen.nameAr)]);
      await render();
      document.querySelector<HTMLElement>(`mat-option[data-code="${chosen.code}"]`)!.click();
      await render();
      if (!answer) return;
      http.expectOne(`${CATALOG}/${chosen.id}`).flush(chosen);
      await render();
    }

    /** The options of a list, after opening it. */
    async function options(id: string) {
      field(id).querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
      await render();
      return [...document.querySelectorAll<HTMLElement>('.mat-mdc-select-panel mat-option')];
    }

    async function choose(id: string, label: string) {
      (await options(id)).find((o) => o.textContent!.includes(label))!.click();
      await render();
    }

    it('saves with only the diagnosis, and shows the new record first', async () => {
      await openForm();
      submit();
      await render();
      http.expectNone(PAGE);
      expect(text()).toContain('validation.required');

      await pick(asthmaEntry);
      expect(text()).toContain('صحي');
      submit();
      const request = http.expectOne(PAGE);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({
        diagnosisId: 'd3',
        subtypeCode: null,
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
      });
      request.flush(
        { ...autism, id: 'm9', diagnosis: { ...autism.diagnosis, nameAr: 'الربو' } },
        { status: 201, statusText: 'Created' },
      );
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(records().map((r) => r.querySelector('h3')!.textContent)).toEqual([
          'الربو',
          'التوحد',
        ]);
      });
    });

    it('says at once that it can bring new sections and items to the open educational diagnosis', async () => {
      const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
      const note = 'diagnosis.newlyLinked.note';
      await openForm();
      http.expectOne(`${API}/students/s1/educational-diagnoses`).flush([
        {
          id: 'e1',
          purpose: 'FirstDiagnosis',
          state: 'InProgress',
          startedAt: '2026-02-10T08:00:00Z',
          startedBy: sara,
        },
      ]);
      await render();
      http.expectNone(DIAGNOSIS);
      await pick(asthmaEntry);
      submit();
      http
        .expectOne(PAGE)
        .flush(
          { ...autism, id: 'm9', enteredAt: '2026-02-20T08:00:00Z' },
          { status: 201, statusText: 'Created' },
        );
      const request = await vi.waitFor(() => {
        harness.detectChanges();
        return http.expectOne(DIAGNOSIS);
      });
      expect(el().textContent).not.toContain(note);
      request.flush({
        ...educational,
        newlyLinked: { medicalDiagnoses: [], disciplines: [motor], sections: [] },
      });
      await render();
      expect(el().textContent).toContain(note);
    });

    it('offers the fields of the record and no others, with only the diagnosis required', async () => {
      await openForm();
      expect([...dialog().querySelectorAll('label')].map((l) => l.htmlFor)).toEqual([
        'medical-diagnosis',
        'medical-subtype',
        'medical-severity',
        'medical-report-code',
        'medical-diagnosed-on',
        'medical-body-type',
        'medical-body-name',
        'medical-professional-name',
        'medical-report-number',
        'medical-report-date',
        'medical-recommendations',
        'medical-notes',
      ]);
      expect(dialog().querySelectorAll('.required')).toHaveLength(1);
      const severities = (await options('medical-severity')).map((o) => o.textContent!.trim());
      expect(severities).toEqual([
        '—',
        'diagnosis.medical.severities.Mild',
        'diagnosis.medical.severities.Moderate',
        'diagnosis.medical.severities.Severe',
        'diagnosis.medical.severities.Profound',
        'diagnosis.medical.severities.NotStated',
      ]);
    });

    it('offers the sub-types of the chosen diagnosis, and clears the choice when it changes', async () => {
      await openForm();
      const disabled = () => field('medical-subtype').getAttribute('aria-disabled');
      expect(disabled()).toBe('true');
      await pick(autismEntry);
      expect(disabled()).toBe('false');
      await choose('medical-subtype', 'مع إعاقة ذهنية');
      expect(field('medical-subtype').textContent).toContain('مع إعاقة ذهنية');

      await pick(hearingEntry);
      expect(text()).toContain('حسي');
      expect(text()).not.toContain('نمائي');
      expect(field('medical-subtype').textContent).not.toContain('مع إعاقة ذهنية');
      expect((await options('medical-subtype')).map((o) => o.textContent!.trim())).toEqual([
        '—',
        'توصيلي',
      ]);
      submit();
      expect(http.expectOne(PAGE).request.body).toMatchObject({
        diagnosisId: 'd2',
        subtypeCode: null,
      });
    });

    it('sends what the report says, without the blanks around it', async () => {
      await openForm();
      await pick(autismEntry);
      await choose('medical-subtype', 'مع إعاقة ذهنية');
      await choose('medical-severity', 'Moderate');
      await choose('medical-body-type', 'DiagnosisCentre');
      type('medical-report-code', ' F84.0 / free text ');
      type('medical-diagnosed-on', '2025-12-01');
      type('medical-body-name', 'Centre');
      type('medical-professional-name', 'Dr. Noura');
      type('medical-report-number', 'R-9');
      type('medical-report-date', '2025-12-03');
      type('medical-recommendations', 'Speech therapy');
      type('medical-notes', '  ');
      submit();
      expect(http.expectOne(PAGE).request.body).toEqual({
        diagnosisId: 'd1',
        subtypeCode: 'WITH_ID',
        severity: 'Moderate',
        reportCode: 'F84.0 / free text',
        diagnosedOn: '2025-12-01',
        bodyType: 'DiagnosisCentre',
        bodyName: 'Centre',
        professionalName: 'Dr. Noura',
        reportNumber: 'R-9',
        reportDate: '2025-12-03',
        recommendations: 'Speech therapy',
        notes: null,
      });
    });

    it.each(['medical-diagnosed-on', 'medical-report-date'])(
      'refuses a date in the future: %s',
      async (id) => {
        await openForm();
        await pick(asthmaEntry);
        type(id, '2999-01-01');
        submit();
        await render();
        http.expectNone(PAGE);
        expect(text()).toContain('diagnosis.errors.future_date');
      },
    );

    it('still saves when the category and sub-types could not be read, and reads them again', async () => {
      await openForm();
      await pick(asthmaEntry, false);
      http.expectOne(`${CATALOG}/d3`).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      button('common.retry', dialog())!.click();
      http.expectOne(`${CATALOG}/d3`).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      submit();
      expect(http.expectOne(PAGE).request.body).toMatchObject({ diagnosisId: 'd3' });
    });

    it.each(['diagnosis_not_offered', 'subtype_not_of_diagnosis'])(
      'says why the API refused the choice, and keeps what was filled in: %s',
      async (code) => {
        await openForm();
        await pick(asthmaEntry);
        type('medical-notes', 'Kept');
        submit();
        http
          .expectOne(PAGE)
          .flush(
            { code: `diagnosis.medical_diagnoses.${code}` },
            { status: 400, statusText: 'Bad Request' },
          );
        await render();
        expect(text()).toContain(`diagnosis.errors.medical_diagnoses.${code}`);
        expect(field('medical-notes').value).toBe('Kept');
      },
    );

    it('closes and loads the page again for someone who may no longer change it', async () => {
      await openForm();
      await pick(asthmaEntry);
      submit();
      http
        .expectOne(PAGE)
        .flush(
          { code: 'diagnosis.medical_diagnoses.supervisor_only' },
          { status: 403, statusText: 'Forbidden' },
        );
      const again = await vi.waitFor(() => http.expectOne(PAGE));
      again.flush({ ...page, canEdit: false, canAdd: false });
      await render();
      expect(el().querySelector('[role=alert]')!.textContent).toContain(
        'diagnosis.errors.medical_diagnoses.supervisor_only',
      );
      expect(button('diagnosis.medical.add')).toBeUndefined();
    });
  });
});
