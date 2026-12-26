import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  LanguageService,
  MyBranch,
  NotificationService,
  SpecialEducationScopeService,
  provideHttp,
} from '@core';
import { DIAGNOSIS_STUDENT_LINKS, DIAGNOSIS_STUDENT_MARKS } from './diagnosis.extensions';

const branch = (id: string, ...systemKeys: string[]): MyBranch => ({
  id,
  code: id,
  nameAr: id,
  nameEn: id,
  isActive: true,
  roles: systemKeys.map((systemKey) => ({ id: systemKey, nameAr: '', nameEn: '', systemKey })),
});
const NOBODY = { isHeadSupervisor: false, supervisorBranches: [] };

describe("the student file's link to the diagnosis page", () => {
  /** Whether the link shows for a student of this branch. */
  function setUp(branches: MyBranch[], scope: object = NOBODY) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: SpecialEducationScopeService, useValue: { scope: signal(scope) } },
      ],
    });
    TestBed.inject(BranchContextService).replace({ userId: 'u1', branches, activeBranchId: null });
    const student = signal<{ id: string; branchId: string } | null>(null);
    const visible = TestBed.runInInjectionContext(() =>
      DIAGNOSIS_STUDENT_LINKS[0].visible(student),
    );
    return (branchId: string, id = 's1') => {
      student.set({ id, branchId });
      TestBed.tick();
      return visible();
    };
  }

  it('opens the page of the student', () => {
    expect(DIAGNOSIS_STUDENT_LINKS[0].route('s1')).toBe('/diagnosis/students/s1');
  });

  it('shows to a Supervisor for the students of their branches only', () => {
    const shows = setUp([branch('ruh'), branch('jed')], {
      isHeadSupervisor: false,
      supervisorBranches: [{ ...branch('ruh') }],
    });
    expect([shows('ruh'), shows('jed')]).toEqual([true, false]);
  });

  it('shows to the Head Supervisor for a student of any branch', () => {
    const shows = setUp([], { isHeadSupervisor: true, supervisorBranches: [] });
    expect(shows('jed')).toBe(true);
  });

  it.each(['branch_manager', 'academic_coordinator'])(
    'shows to a %s for the students of the branch where they hold the role',
    (role) => {
      const shows = setUp([branch('ruh', role), branch('jed', 'teacher')]);
      expect([shows('ruh'), shows('jed')]).toEqual([true, false]);
    },
  );

  it('shows to the Organization Administrator for a student of any branch', () => {
    const shows = setUp([branch('ruh', 'company_admin')]);
    expect([shows('ruh'), shows('jed')]).toEqual([true, true]);
  });

  it.each(['platform_admin', 'teacher', 'specialist', 'administrative_staff'])(
    'does not show to a %s',
    (role) => {
      expect(setUp([branch('ruh', role)])('ruh')).toBe(false);
    },
  );

  describe.each(['teacher', 'specialist'])('for a %s', (role) => {
    const team = (id: string) => `/api/v1/diagnosis/students/${id}/care-team`;

    it('shows on the file of a student whose care team they are on, and on no other', () => {
      const shows = setUp([branch('ruh', role)]);
      const http = TestBed.inject(HttpTestingController);
      expect(shows('ruh')).toBe(false);
      http.expectOne(team('s1')).flush({});
      expect(shows('ruh')).toBe(true);

      expect(shows('ruh', 's2')).toBe(false);
      http
        .expectOne(team('s2'))
        .flush({ code: 'diagnosis.students.not_found' }, { status: 404, statusText: 'Not Found' });
      expect(shows('ruh', 's2')).toBe(false);
    });
  });

  it.each(['branch_manager', 'administrative_staff'])(
    'asks the API nothing for a %s: the role decides',
    (role) => {
      setUp([branch('ruh', role)])('ruh');
      TestBed.inject(HttpTestingController).verify();
    },
  );
});

describe('the mark "Medical report missing" on the student file', () => {
  const MARK = '/api/v1/diagnosis/students/s1/report-mark';
  const [mark] = DIAGNOSIS_STUDENT_MARKS;

  it('may be known by the readers of the diagnosis page and by nobody else', () => {
    expect(mark.visible).toBe(DIAGNOSIS_STUDENT_LINKS[0].visible);
  });

  function ask() {
    const error = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttp(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: AuthService, useValue: { accessToken: () => null } },
        { provide: BranchContextService, useValue: { activeBranchId: () => 'ruh' } },
        { provide: LanguageService, useValue: { code: () => 'ar' } },
        { provide: NotificationService, useValue: { error } },
      ],
    });
    const answers: unknown[] = [];
    TestBed.runInInjectionContext(() => mark.carriedBy())('s1').subscribe({
      next: (missing) => answers.push(missing),
      error: () => answers.push('failed'),
    });
    return { request: TestBed.inject(HttpTestingController).expectOne(MARK), answers, error };
  }

  it.each([true, false])('is what the API says of the student: %s', (medicalReportMissing) => {
    const { request, answers } = ask();
    request.flush({ medicalReportMissing });
    expect(answers).toEqual([medicalReportMissing]);
  });

  it('fails without a word to the user', () => {
    const { request, answers, error } = ask();
    request.flush(null, { status: 503, statusText: 'Unavailable' });
    expect(answers).toEqual(['failed']);
    expect(error).not.toHaveBeenCalled();
  });
});
