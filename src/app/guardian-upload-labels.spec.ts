import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  DEFINITION_TYPES,
  LanguageService,
  MY_CHILD_CARDS,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { StudentDiagnosisPageView } from '@modules/diagnosis/feature-student-diagnosis/student-diagnosis-page';
import { StudentsApi } from '@modules/students/data-access/students.api';
import { MyChild } from '@modules/students/feature-my-children/my-children';
import { of } from 'rxjs';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';
import arStudents from '../../public/i18n/students/ar.json';
import enStudents from '../../public/i18n/students/en.json';
import { appConfig } from './app.config';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  root: { ...arRoot, students: arStudents, diagnosis: arDiagnosis },
  diagnosis: arDiagnosis,
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  root: { ...enRoot, students: enStudents, diagnosis: enDiagnosis },
  diagnosis: enDiagnosis,
};
type Translated = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(diagnosis|definitions|common|validation|status)\.\w|[{}]/;

const API = '/api/v1/diagnosis';
const MY_UPLOADS = `${API}/my-children/s1/report-uploads`;
const student = {
  id: 's1',
  studentNumber: 'RA-1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  branchId: 'b1',
};
const child = {
  student: {
    ...student,
    hasPhoto: false,
    dateOfBirth: '2016-03-10',
    gender: 'Male',
    idNumber: '1',
    primaryLanguage: null,
    address: {},
  },
  guardians: [],
  siblings: [],
  enrolments: [],
  family: null,
};
const noura = { id: 'u9', fullName: 'نورة', fullNameEn: 'Noura' };
const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };

// Here and not in a module: Students and Diagnosis meet only in the app, and so do the real translations.
describe('the medical reports of a guardian, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(component: Type<unknown>, input: string, translated: Translated) {
    const { language, root, diagnosis } = translated;
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { [language]: root, [`diagnosis/${language}`]: diagnosis },
          translocoConfig: { availableLangs: [language], defaultLang: language },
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
            isAuthenticated: () => false,
            user: () => null,
            permissions: () => new Set(),
            hasPermission: () => false,
            hasPermissionAny: () => false,
          },
        },
        {
          provide: StudentsApi,
          useValue: { myChild: () => of(child), myChildResults: () => of([]) },
        },
        // The card as the app registers it.
        ...appConfig.providers.filter((p) => 'provide' in p && p.provide === MY_CHILD_CARDS),
      ],
    });
    await TestBed.inject(LanguageService).use(language);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(component);
    fixture.componentRef.setInput(input, 's1');
    const render = async () => {
      for (let i = 0; i < 2; i++) {
        await new Promise((resolve) => setTimeout(resolve));
        fixture.detectChanges();
      }
    };
    await render();
    return { http, render, el: fixture.nativeElement as HTMLElement };
  }

  it.each([
    {
      ...arabic,
      texts: ['إرسال تقرير طبي', 'تراجع المدرسة الملف أولًا', 'بانتظار المدرسة', 'قُبل في'],
      wrong: 'اختر ملف PDF أو JPG أو PNG.',
    },
    {
      ...english,
      texts: [
        'Send a medical report',
        'The school checks the file first',
        'Waiting for the school',
        'Accepted on',
      ],
      wrong: 'Choose a PDF, JPG or PNG file.',
    },
  ])("are on the child's page of the guardian ($language)", async (given) => {
    const { texts, wrong, dir, ...translated } = given;
    const { el, http, render } = await open(MyChild, 'id', { ...translated, dir } as Translated);
    expect(document.documentElement.dir).toBe(dir);
    // The code of the card loads on its own.
    const request = await vi.waitFor(async () => {
      await render();
      return http.expectOne(MY_UPLOADS);
    });
    const upload = { fileName: 'report.pdf', sizeBytes: 1, uploadedAt: '2026-03-02T08:00:00Z' };
    request.flush([
      { ...upload, id: 'g2', state: 'Waiting', acceptedAt: null },
      { ...upload, id: 'g1', state: 'Accepted', acceptedAt: '2026-03-05T08:00:00Z' },
    ]);
    await render();
    const card = el.querySelector<HTMLElement>('app-my-uploads-card')!;
    for (const text of texts) expect(card.textContent).toContain(text);

    const picker = card.querySelector<HTMLInputElement>('#my-upload-file')!;
    Object.defineProperty(picker, 'files', { value: [new File(['x'], 'a.docx')] });
    picker.dispatchEvent(new Event('change'));
    await render();
    expect(card.textContent).toContain(wrong);
    expect(card.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: ['ملفات من ولي الأمر بانتظار القبول', 'أرسله نورة', 'من ولي الأمر', 'قُبل بواسطة سارة'],
      accept: 'تشخيص طبي جديد',
    },
    {
      ...english,
      texts: ['Waiting uploads', 'Sent by Noura', 'From the guardian', 'Accepted by Sara'],
      accept: 'A new medical diagnosis',
    },
  ])("are on the student's diagnosis page of a Supervisor ($language)", async (given) => {
    const { texts, accept, ...translated } = given;
    const { el, http, render } = await open(
      StudentDiagnosisPageView,
      'studentId',
      translated as Translated,
    );
    const guardianUpload = {
      uploadedBy: noura,
      uploadedAt: '2026-03-02T08:00:00Z',
      acceptedBy: sara,
      acceptedAt: '2026-03-05T08:00:00Z',
    };
    http.expectOne(`${API}/students/s1/medical-diagnoses`).flush({
      student,
      canEdit: true,
      canAdd: true,
      canOpenFiles: true,
      canAcceptUploads: true,
      facts: {
        noorCategory: null,
        disabilityCardNumber: null,
        disabilityCardExpiry: null,
        updatedBy: null,
        updatedAt: null,
        version: null,
      },
      reDiagnosis: null,
      medicalDiagnoses: [
        {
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
          files: [
            {
              id: 'f1',
              kind: 'Audiogram',
              fileName: 'hearing.pdf',
              contentType: 'application/pdf',
              sizeBytes: 1,
              attachedBy: sara,
              attachedAt: '2026-03-05T08:00:00Z',
              guardianUpload,
            },
          ],
        },
      ],
    });
    await render();
    http.expectOne(`${API}/students/s1/report-uploads`).flush([
      {
        id: 'w1',
        fileName: 'clinic.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1,
        uploadedBy: noura,
        uploadedAt: '2026-03-02T08:00:00Z',
        version: 7,
      },
    ]);
    await render();
    const shown = el.textContent!.replace(/\s+/g, ' ');
    for (const text of texts) expect(shown).toContain(text);
    expect(shown).not.toMatch(RAW);

    el.querySelector<HTMLElement>('app-waiting-uploads-card li > button')!.click();
    await render();
    const dialog = document.querySelector('app-accept-upload-dialog')!;
    expect(dialog.textContent).toContain(accept);
    dialog.querySelector<HTMLElement>('mat-radio-button:last-child input')!.click();
    await render();
    dialog.querySelector<HTMLElement>('[type=submit]')!.click();
    await render();
    expect(dialog.textContent).not.toMatch(RAW);
  });
});
