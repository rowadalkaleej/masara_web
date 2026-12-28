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
import {
  GuardianIep,
  GuardianIepPage,
  GuardianObjective,
  GuardianObjectiveProgress,
  GuardianSession,
} from '../data-access/guardian-models';
import { myChildIepRoutes } from '../my-child-iep.routes';
import { myChildReportRoutes } from '../my-child-report.routes';
import { myChildWeekRoutes } from '../my-child-week.routes';

export const MY_IEPS = '/api/v1/iep/my-children/s1/ieps';

export const childObjective: GuardianObjective = {
  performance: { ar: 'يقرأ عشر كلمات', en: 'Reads ten words' },
  condition: { ar: 'من بطاقات', en: 'From cards' },
  criterion: { ar: 'دون مساعدة', en: 'Without help' },
  status: 'InProgress',
  measurementType: 'Rating',
  unit: null,
  direction: null,
  baseline: 4,
  baselineOn: '2026-03-02',
  target: 8,
};

/** With the parts that are on by default. */
export const childIep: GuardianIep = {
  id: 'i1',
  status: 'Active',
  startDate: '2026-03-12',
  endDate: '2026-06-25',
  endedOn: null,
  presentLevel: [
    {
      domain: { ar: 'التواصل', en: 'Communication' },
      strengths: { ar: 'يتواصل بالنظر', en: 'Makes eye contact' },
      needs: { ar: null, en: 'Needs more words' },
    },
    {
      domain: { ar: 'الحركي', en: 'Motor' },
      strengths: null,
      needs: { ar: 'يحتاج إلى توازن', en: 'Needs balance' },
    },
  ],
  familyPriorities: 'Asks for water',
  goalsAndObjectives: [
    {
      domain: { ar: 'التواصل', en: 'Communication' },
      subject: null,
      objectives: [childObjective],
    },
  ],
  services: [
    {
      service: { ar: 'علاج النطق', en: 'Speech therapy' },
      provider: { fullName: 'منى', fullNameEn: 'Mona' },
      sessionsPerWeek: 2,
      sessionMinutes: 45,
      mode: 'Individual',
      startDate: '2026-03-12',
      endDate: '2026-06-25',
    },
  ],
  placement: { kind: 'ResourceRoom', periodsPerWeek: null, sharedActivities: null },
};

/** How far the child is with the same objective. */
export const childProgress: GuardianObjectiveProgress = {
  performance: childObjective.performance,
  status: 'InProgress',
  measurementType: 'Rating',
  unit: null,
  percent: 58.3,
  latest: { value: 7, date: '2026-04-09' },
};
const notStarted: GuardianObjectiveProgress = {
  ...childProgress,
  performance: { ar: null, en: 'Waits for a turn' },
  status: 'NotStarted',
  percent: 0,
  latest: null,
};

/** With something in every part. */
export const fullChildIep: GuardianIep = {
  ...childIep,
  studentViews: 'I like to draw',
  goalsAndObjectives: [
    {
      domain: { ar: 'الأكاديمي', en: 'Academic' },
      subject: { ar: 'لغتي', en: 'Arabic language' },
      objectives: [
        childObjective,
        { ...childObjective, status: 'NotStarted', measurementType: 'PercentCorrect' },
        {
          ...childObjective,
          status: 'Mastered',
          measurementType: 'Quantity',
          unit: { ar: 'دقائق', en: 'minutes' },
          direction: 'HigherIsBetter',
          baselineOn: null,
        },
        {
          ...childObjective,
          status: 'Stopped',
          measurementType: 'Quantity',
          unit: { ar: 'مرات', en: 'times' },
          direction: 'LowerIsBetter',
          baseline: null,
          baselineOn: null,
        },
      ],
    },
  ],
  services: [{ ...childIep.services![0], mode: 'Group', endDate: '2026-05-01' }],
  supportServices: [
    {
      service: { ar: 'دعم اجتماعي', en: 'Social support' },
      goal: 'Joins in play',
      activities: 'A meeting every week',
      startDate: '2026-04-01',
      endDate: '2026-06-25',
      outsideCentre: 'Hope centre',
    },
  ],
  accommodations: [
    {
      accommodation: { ar: 'وقت أطول', en: 'Longer time' },
      type: 'Tests',
      forAllSubjects: true,
      subjects: [],
      note: 'Ten minutes',
    },
    {
      accommodation: { ar: 'مقعد أمامي', en: 'Front seat' },
      type: 'ClassroomEnvironment',
      forAllSubjects: false,
      subjects: [
        { ar: 'رياضيات', en: 'Math' },
        { ar: 'علوم', en: 'Science' },
      ],
      note: null,
    },
  ],
  progress: {
    percent: 41.7,
    mastered: 1,
    of: 4,
    goals: [
      {
        domain: { ar: 'الأكاديمي', en: 'Academic' },
        subject: { ar: 'لغتي', en: 'Arabic language' },
        percent: 52.1,
        mastered: 1,
        of: 3,
        isMastered: false,
        objectives: [
          childProgress,
          {
            ...childProgress,
            performance: { ar: null, en: 'Names animals' },
            status: 'Mastered',
            measurementType: 'PercentCorrect',
            percent: null,
            latest: { value: 66.67, date: '2026-04-10' },
          },
          {
            ...childProgress,
            performance: { ar: null, en: 'Greets by itself' },
            measurementType: 'Quantity',
            unit: { ar: 'مرات', en: 'times' },
          },
        ],
      },
      {
        domain: { ar: 'التواصل', en: 'Communication' },
        subject: null,
        percent: 0,
        mastered: 0,
        of: 1,
        isMastered: false,
        objectives: [notStarted],
      },
    ],
  },
  placement: { kind: 'PartialInclusion', periodsPerWeek: 6, sharedActivities: 'Art' },
  transitionPlan: {
    type: 'NextStage',
    expectedDate: '2026-09-01',
    actions: [
      { description: 'Visit the school', dueDate: '2026-05-01', isDone: true },
      { description: 'Meet the teacher', dueDate: '2026-06-01', isDone: false },
    ],
  },
  familyRole: {
    practices: [
      {
        objective: { ar: 'يقرأ عشر كلمات', en: 'Reads ten words' },
        instruction: { ar: null, en: 'Read together' },
      },
    ],
    contactHow: 'By phone',
    contactHowOften: 'Every week',
    guidance: 'Praise him',
  },
  behaviourPlan: [
    {
      behaviour: 'Leaves his seat',
      likelyReason: 'Sensory',
      strategies: [{ ar: 'النمذجة', en: 'Modelling' }],
      replacementBehaviour: 'Asks for a break',
      whatToDo: 'Stay calm',
    },
  ],
  medicalInformation: { needToKnow: 'Has asthma', medications: 'Inhaler 2 puffs' },
};

export const secondTerm = {
  id: 't2',
  nameAr: 'الفصل الثاني',
  nameEn: 'Second term',
  startDate: '2026-02-01',
  endDate: '2026-06-25',
  isCurrent: true,
};
export const firstTerm = {
  id: 't1',
  nameAr: 'الفصل الأول',
  nameEn: 'First term',
  startDate: '2025-09-01',
  endDate: '2026-01-15',
  isCurrent: false,
};

export const childIeps: GuardianIepPage = {
  student: { id: 's1', studentNumber: 'RA-1', fullNameAr: 'ريم', fullNameEn: 'Reem' },
  terms: [secondTerm],
  termId: 't2',
  ieps: [childIep],
};

interface Texts {
  language: LanguageCode;
  translations: Translation;
}
const KEYS: Texts = { language: 'en', translations: {} };

/** Opens a page of this module for a guardian. Without `given` in English, with keys as texts. */
export async function openForGuardian(url: string, given = KEYS) {
  const { language, translations } = given;
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [language]: translations },
        translocoConfig: { availableLangs: [language], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter(
        [
          { path: 'my-children/:studentId/iep', children: myChildIepRoutes },
          { path: 'my-children/:studentId/week', children: myChildWeekRoutes },
          { path: 'my-children/:studentId/reports/:reportId', children: myChildReportRoutes },
        ],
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
          isAuthenticated: () => true,
          permissions: () => new Set(),
          user: () => ({ id: 'u9', mustChangePassword: false }),
          hasPermission: () => true,
          hasPermissionAny: () => true,
        },
      },
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  localStorage.removeItem('masara.lang');
  const http = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const harness = await RouterTestingHarness.create();
  const render = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
    }
  };
  await router.navigateByUrl(url);
  await render();
  const el = harness.fixture.nativeElement as HTMLElement;
  return { el, http, router, render };
}

/** Opens the page of the IEP of the child `s1`. */
export async function openMyIep(query = '', given = KEYS) {
  const page = await openForGuardian(`/my-children/s1/iep${query}`, given);
  const { http, render } = page;
  return {
    ...page,
    /** Answers the request for this term, or for the current one. */
    answer: async (page: GuardianIepPage, term: string | null = null) => {
      http.expectOne((r) => r.url === MY_IEPS && r.params.get('termId') === term).flush(page);
      await render();
    },
    /** Answers the request for a page of the sessions of an IEP, and gives what it asked for. */
    answerSessions: async (sessions: GuardianSession[], total = sessions.length, iepId = 'i1') => {
      const asked = http.expectOne((r) => r.url === `${MY_IEPS}/${iepId}/sessions`);
      asked.flush({ items: sessions, page: 1, pageSize: 20, totalCount: total });
      await render();
      return asked.request.params.toString();
    },
  };
}
