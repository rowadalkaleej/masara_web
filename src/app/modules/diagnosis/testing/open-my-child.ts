import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  LanguageCode,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { GuardianDiagnosis, GuardianDiagnosisPage } from '../data-access/guardian-models';
import { myChildDiagnosisRoutes } from '../my-child-diagnosis.routes';
import { API, iqTest, language, speech, student, voice } from './sections';

export const MY_CHILD = `${API}/my-children/s1`;

export const childPage: GuardianDiagnosisPage = {
  student,
  facts: {
    noorCategory: 'توحد',
    disabilityCardNumber: '7788',
    disabilityCardExpiry: '2027-05-01',
  },
  medicalDiagnoses: [
    {
      id: 'm1',
      diagnosis: { id: 'd1', code: 'ASD', nameAr: 'التوحد', nameEn: 'Autism' },
      category: { id: 'c1', code: 'NEURO', nameAr: 'نمائي', nameEn: 'Neurodevelopmental' },
      subtype: { code: 'L1', nameAr: 'المستوى الأول', nameEn: 'Level 1' },
      severity: 'Mild',
      diagnosedOn: '2025-11-02',
      bodyType: 'GovernmentHospital',
      bodyName: 'مستشفى الملك فهد',
      professionalName: 'د. ليلى',
      reportNumber: 'R-55',
      reportDate: '2025-11-05',
      recommendations: 'Speech sessions',
      state: 'Current',
      enteredAt: '2026-02-01T08:00:00Z',
      files: [
        {
          id: 'f1',
          kind: 'Report',
          fileName: 'report.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
          attachedAt: '2026-02-03T08:00:00Z',
        },
      ],
    },
  ],
  educationalDiagnoses: [
    { id: 'e1', purpose: 'FirstDiagnosis', approvedAt: '2026-03-12T08:00:00Z' },
  ],
};

const item: GuardianDiagnosis['sections'][number]['items'][number] = {
  id: 'i1',
  nameAr: 'يسمي الصور',
  nameEn: 'Names pictures',
  type: 'Rating',
  skillArea: language,
  unit: null,
  target: null,
  direction: null,
  rating: 4,
  value: null,
  answer: null,
  note: 'With two pictures',
  isWeakPoint: true,
  decision: 'AddToIep',
  decisionNote: 'Start with animals',
};

export const childDiagnosis: GuardianDiagnosis = {
  id: 'e1',
  purpose: 'FirstDiagnosis',
  startedAt: '2026-03-05T08:00:00Z',
  approvedAt: '2026-03-12T08:00:00Z',
  category: { id: 'c9', code: 'ASD', nameAr: 'اضطراب طيف التوحد', nameEn: 'Autism spectrum' },
  degree: 'Moderate',
  recommendations: 'Small groups',
  outcome: 'Eligible',
  sections: [
    {
      id: 'sec1',
      discipline: speech,
      strengths: 'Likes stories',
      needs: 'Longer sentences',
      observations: 'Calm in class',
      note: 'Good progress',
      tools: [{ tool: iqTest, appliedOn: '2026-03-06', scores: [{ name: 'Total', value: '85' }] }],
      items: [
        item,
        {
          ...item,
          id: 'i2',
          nameAr: 'يركز',
          nameEn: 'Keeps attention',
          type: 'Quantity',
          skillArea: voice,
          unit: { ar: 'دقائق', en: 'minutes' },
          target: 15,
          direction: 'HigherIsBetter',
          rating: null,
          value: 20,
          note: null,
          isWeakPoint: false,
          decision: null,
          decisionNote: null,
        },
        {
          ...item,
          id: 'i3',
          nameAr: 'يقفز',
          nameEn: 'Jumps',
          type: 'YesNo',
          rating: null,
          note: null,
          isWeakPoint: false,
          decision: null,
          decisionNote: null,
        },
      ],
      skillAreas: [
        { skillArea: language, percentage: 66.6666 },
        { skillArea: voice, percentage: null },
      ],
      checklists: [
        {
          name: { ar: 'تقييم النطق', en: 'Speech assessment' },
          sections: [{ name: { ar: 'الاستماع', en: 'Listening' }, percentage: 33.3333 }],
        },
      ],
      ratingMeanings: [
        { from: 0, to: 3, nameAr: 'مساعدة كاملة', nameEn: 'Full help' },
        { from: 4, to: 10, nameAr: 'مساعدة جزئية', nameEn: 'Partial help' },
      ],
    },
  ],
};

/**
 * Opens a page of a guardian about the diagnosis of their child `s1`, over a mocked API and with keys as texts. Given
 * translations, it shows them in their language instead.
 */
export async function openMyChild(
  path = '',
  translated?: { language: LanguageCode; translations: Translation },
) {
  const lang = translated?.language ?? 'en';
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [lang]: translated?.translations ?? {} },
        translocoConfig: { availableLangs: [lang], defaultLang: lang },
      }),
    ],
    providers: [
      provideRouter(
        [{ path: 'my-children/:studentId/diagnosis', children: myChildDiagnosisRoutes }],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => !translated,
          permissions: () => new Set(),
          user: () => ({ id: 'u9', mustChangePassword: false }),
          hasPermission: () => true,
        },
      },
    ],
  });
  if (translated) await TestBed.inject(LanguageService).use(lang);
  const harness = await RouterTestingHarness.create();
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const render = async () => {
    await settle();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
  };
  await TestBed.inject(Router).navigateByUrl(`/my-children/s1/diagnosis${path}`);
  await render();
  const el = harness.fixture.nativeElement as HTMLElement;
  return {
    http: TestBed.inject(HttpTestingController),
    el,
    render,
    button: (text: string, root: ParentNode = el) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(text)),
  };
}
