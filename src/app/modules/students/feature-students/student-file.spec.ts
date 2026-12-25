import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Translation, TranslocoTestingModule, provideTransloco } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  EffectiveSettingsService,
  STUDENT_ACTIONS,
  STUDENT_LINKS,
  StudentAction,
  StudentLink,
  provideHttp,
  provideTheme,
} from '@core';
import { Observable, Subject, of } from 'rxjs';
import { StudentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StudentFile } from './student-file';

const student = {
  id: 's1',
  studentNumber: 'RA-1',
  branchId: 'b1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  idType: 'NationalId',
  idNumber: '1',
  dateOfBirth: '2016-03-10',
  hasPhoto: false,
  nationalityId: null,
  address: {},
  passport: {},
  social: {},
  noor: {},
  previousSchools: [],
} as unknown as StudentDetails;

describe('the student file', () => {
  it('links to the pages of other modules that the user may open for the branch of the student', async () => {
    const seesBranch = signal('b2');
    const link: StudentLink = {
      key: 'page',
      labelKey: 'studentLinks.page',
      icon: 'stethoscope',
      route: (id) => `/other/${id}`,
      visible: () => (branchId) => branchId === seesBranch(),
    };
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => false,
            permissions: () => new Set(),
            hasPermission: () => false,
            hasPermissionAny: () => false,
          },
        },
        {
          provide: StudentsApi,
          useValue: {
            student: () => of(student),
            guardians: () => of([]),
            enrolments: () => of([]),
            nationalities: () => of([]),
          },
        },
        { provide: STUDENT_LINKS, multi: true, useValue: [link] },
      ],
    });
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    await fixture.whenStable();
    const shown = () => (fixture.nativeElement as HTMLElement).querySelector('a[href="/other/s1"]');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('RA-1');
    expect(shown()).toBeNull();

    seesBranch.set('b1');
    await fixture.whenStable();
    expect(shown()!.textContent).toContain('studentLinks.page');
  });
});

@Component({ selector: 'app-refer-stub', template: '' })
class ReferStub {}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('an action of another module on the student file', () => {
  it('opens its dialog once the texts of that module are there', async () => {
    const texts = new Subject<Translation>();
    class Loader {
      getTranslation(path: string): Observable<Translation> {
        return path === 'other/en' ? texts : of({});
      }
    }
    const action: StudentAction = {
      key: 'refer',
      labelKey: 'studentActions.refer',
      icon: 'edit',
      anyOf: ['other.send'],
      statuses: ['Active'],
      scope: 'other',
      load: () => Promise.resolve(ReferStub),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        provideTransloco({
          config: { availableLangs: ['en'], defaultLang: 'en', prodMode: true },
          loader: Loader,
        }),
        { provide: APP_CONFIG, useValue: { apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: signal(null),
            hasPermission: () => false,
            hasPermissionAny: (codes: readonly string[]) => codes.includes('other.send'),
          },
        },
        {
          provide: EffectiveSettingsService,
          useValue: {
            timeZone: signal('Asia/Riyadh'),
            dateFormat: signal('dd/MM/yyyy'),
            calendar: signal('gregorian'),
          },
        },
        { provide: STUDENT_ACTIONS, multi: true, useValue: [action] },
      ],
    });
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .match((r) => r.url.endsWith('/students/s1'))
      .forEach((r) =>
        r.flush({
          id: 's1',
          studentNumber: 'RA-1',
          fullNameAr: 'طالب',
          fullNameEn: null,
          status: 'Active',
          gender: 'Male',
          idType: 'NationalId',
          idNumber: '1000000000',
          dateOfBirth: '2018-01-01',
        }),
      );
    await settle();
    fixture.detectChanges();
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLElement) =>
      b.textContent!.includes('studentActions.refer'),
    ) as HTMLButtonElement;
    button.click();
    await settle();
    expect(document.querySelector('app-refer-stub')).toBeNull();

    texts.next({});
    texts.complete();
    await settle();
    expect(document.querySelector('app-refer-stub')).not.toBeNull();
  });
});
