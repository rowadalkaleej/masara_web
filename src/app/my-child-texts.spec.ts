import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { Translation, provideTransloco } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  LanguageService,
  MY_CHILD_CARDS,
  provideHttp,
  provideTheme,
} from '@core';
import { StudentsApi } from '@modules/students/data-access/students.api';
import { MyChild } from '@modules/students/feature-my-children/my-children';
import { Observable, Subject, of } from 'rxjs';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';
import enIep from '../../public/i18n/iep/en.json';
import enStudents from '../../public/i18n/students/en.json';
import { appConfig } from './app.config';

const child = {
  student: {
    id: 's1',
    studentNumber: 'RA-1',
    fullNameAr: 'ليان',
    fullNameEn: 'Layan',
    hasPhoto: false,
    dateOfBirth: '2018-01-01',
    gender: 'Female',
    idNumber: '1',
    primaryLanguage: null,
    address: {},
  },
  guardians: [],
  siblings: [],
  enrolments: [],
  family: null,
};

/** The card with the questions of the school is always there, and has something in it only when there are some. */
const questions = {
  educationalDiagnosisId: 'e1',
  items: [
    {
      ...{ itemId: 'i1', nameAr: 'يقفز', nameEn: 'Jumps', type: 'YesNo', unit: null },
      ...{ rating: null, value: null, answer: null, note: null },
    },
  ],
  ratingMeanings: [],
  version: 1,
};

const DIAGNOSIS = ['app-my-questions-card', 'app-my-diagnosis-link-card', 'app-my-uploads-card'];
const IEP = ['app-my-iep-link-card', 'app-my-reports'];

// Here and not in a module: the page and its cards meet only in the app.
describe("the cards on a child's page", () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  it('wait for the texts of their own module, and none is without a name meanwhile', async () => {
    const held: Record<string, Subject<Translation>> = {
      'diagnosis/en': new Subject(),
      'iep/en': new Subject(),
    };
    const there: Record<string, Translation> = { en: enRoot, 'students/en': enStudents };
    class Loader {
      getTranslation(path: string): Observable<Translation> {
        return held[path] ?? of(there[path] ?? {});
      }
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        provideTransloco({
          config: { availableLangs: ['en'], defaultLang: 'en', prodMode: true },
          loader: Loader,
        }),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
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
        // The cards as the app registers them.
        ...appConfig.providers.filter((p) => 'provide' in p && p.provide === MY_CHILD_CARDS),
      ],
    });
    await TestBed.inject(LanguageService).use('en');
    const fixture = TestBed.createComponent(MyChild);
    fixture.componentRef.setInput('id', 's1');
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const render = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((resolve) => setTimeout(resolve));
        fixture.detectChanges();
        // The school has a question, and there is no report and no file yet.
        http
          .match((r) => r.method === 'GET')
          .forEach((r) => r.flush(r.request.url.endsWith('/parent-items') ? [questions] : []));
      }
    };
    const shown = () => [...DIAGNOSIS, ...IEP].filter((selector) => el.querySelector(selector));
    const nameless = () =>
      [...el.querySelectorAll('.extra :is(h2, h3, a, button, label)')].filter(
        (e) => !e.textContent!.trim() && !e.getAttribute('aria-label'),
      );
    const arrive = async (path: string, texts: Translation) => {
      held[path].next(texts);
      held[path].complete();
      await render();
    };

    // With the code of the cards there, only their texts are still to come.
    const cards = TestBed.inject(MY_CHILD_CARDS).flat();
    await Promise.all(cards.map((card) => card.load()));
    await render();
    expect(el.querySelector('h1')!.textContent).toContain('Layan');
    expect(nameless()).toEqual([]);
    expect(shown()).toEqual([]);

    await arrive('iep/en', enIep);
    expect(shown()).toEqual(IEP);
    expect(nameless()).toEqual([]);
    expect(el.querySelector('app-my-iep-link-card')!.textContent).toContain(enIep.myIep.open);

    await arrive('diagnosis/en', enDiagnosis);
    expect(shown()).toEqual([...DIAGNOSIS, ...IEP]);
    expect(nameless()).toEqual([]);
    const asked = el.querySelector('app-my-questions-card')!.textContent;
    expect(asked).toContain(enDiagnosis.myQuestions.title);
    expect(asked).toContain('Jumps');
  });
});
