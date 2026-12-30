import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  STUDENT_LINKS,
  STUDENT_MARKS,
  SpecialEducationScopeService,
  provideTheme,
} from '@core';
import { DIAGNOSIS_STUDENT_LINKS, DIAGNOSIS_STUDENT_MARKS } from '@modules/diagnosis';
import { StudentsApi } from '@modules/students/data-access/students.api';
import { StudentFile } from '@modules/students/feature-students/student-file';
import { of } from 'rxjs';

const TEAM = '/api/v1/diagnosis/students/s1/care-team';
const MARK = '/api/v1/diagnosis/students/s1/report-mark';

const student = {
  id: 's1',
  studentNumber: 'RA-1',
  branchId: 'ruh',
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
};

// Here and not in a module, because Students and Diagnosis meet only in the app.
describe('what the Diagnosis module adds to the student file', () => {
  /** Opens the file of a student of Riyadh for someone who holds this role there. */
  async function open(systemKey: string) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => false,
            permissions: () => new Set(),
            permissionsBranchId: () => 'ruh',
            hasPermission: () => false,
            hasPermissionAny: () => false,
          },
        },
        {
          provide: SpecialEducationScopeService,
          useValue: { scope: signal({ isHeadSupervisor: false, supervisorBranches: [] }) },
        },
        {
          provide: StudentsApi,
          useValue: {
            student: () => of(student),
            guardians: () => of([]),
            enrolments: () => of([]),
            nationalities: () => of([]),
            suspensions: () => of([]),
            results: () => of([]),
            relations: () => of({ guardians: [], family: null, siblings: [] }),
            listNames: () => of([]),
          },
        },
        { provide: STUDENT_LINKS, multi: true, useValue: DIAGNOSIS_STUDENT_LINKS },
        { provide: STUDENT_MARKS, multi: true, useValue: DIAGNOSIS_STUDENT_MARKS },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [
        {
          id: 'ruh',
          code: 'RUH',
          nameAr: 'الرياض',
          nameEn: 'Riyadh',
          isActive: true,
          roles: [{ id: 'r1', nameAr: '', nameEn: '', systemKey }],
        },
      ],
      activeBranchId: 'ruh',
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    const render = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    await render();
    await render();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('RA-1');
    return {
      http,
      render,
      /** What else the API was asked. The icons of the page come over HTTP too. */
      unanswered: () =>
        http.match((r) => r.url.startsWith('/api/')).map(({ request }) => request.url),
      link: () => !!el.querySelector('a[href="/diagnosis/students/s1"]'),
      mark: () => el.querySelector('.meta')!.textContent!.includes('medicalReportMissing'),
    };
  }

  describe.each(['teacher', 'specialist'])('for a %s', (role) => {
    it('shows the link and "Medical report missing" to a care team member, and asks once who they are', async () => {
      const { http, render, link, mark, unanswered } = await open(role);
      expect([link(), mark()]).toEqual([false, false]);
      http.expectNone(MARK);

      // One request answers for both the link and the mark.
      http.expectOne(TEAM).flush({});
      await render();
      expect(link()).toBe(true);
      http.expectOne(MARK).flush({ medicalReportMissing: true });
      await render();
      expect(mark()).toBe(true);
      expect(unanswered()).toEqual([]);
    });

    it('shows neither to one who is not on the care team, and does not ask for the mark', async () => {
      const { http, render, link, mark, unanswered } = await open(role);
      http
        .expectOne(TEAM)
        .flush({ code: 'diagnosis.students.not_found' }, { status: 404, statusText: 'Not Found' });
      await render();
      expect([link(), mark()]).toEqual([false, false]);
      expect(unanswered()).toEqual([]);
    });
  });

  it('shows both to a Branch Manager without asking about the care team', async () => {
    const { http, render, link, mark, unanswered } = await open('branch_manager');
    expect(link()).toBe(true);
    http.expectOne(MARK).flush({ medicalReportMissing: true });
    await render();
    expect(mark()).toBe(true);
    expect(unanswered()).toEqual([]);
  });
});
