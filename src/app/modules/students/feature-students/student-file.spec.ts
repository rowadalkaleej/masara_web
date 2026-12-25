import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, STUDENT_LINKS, StudentLink, provideTheme } from '@core';
import { of } from 'rxjs';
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
      visible: (student) => computed(() => student()?.branchId === seesBranch()),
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
