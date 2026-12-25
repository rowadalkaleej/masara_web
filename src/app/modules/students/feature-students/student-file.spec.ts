import { Provider, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  STUDENT_LINKS,
  STUDENT_MARKS,
  StudentLink,
  StudentMark,
  provideTheme,
} from '@core';
import { Subject, of } from 'rxjs';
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
  /** Opens the file of student s1, of branch b1, with what other modules contribute to it. */
  async function open(...contributed: Provider[]) {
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
        contributed,
      ],
    });
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('RA-1');
    return { fixture, el };
  }

  it('links to the pages of other modules that the user may open for the branch of the student', async () => {
    const seesBranch = signal('b2');
    const link: StudentLink = {
      key: 'page',
      labelKey: 'studentLinks.page',
      icon: 'stethoscope',
      route: (id) => `/other/${id}`,
      visible: (student) => computed(() => student()?.branchId === seesBranch()),
    };
    const { fixture, el } = await open({ provide: STUDENT_LINKS, multi: true, useValue: [link] });
    const shown = () => el.querySelector('a[href="/other/s1"]');
    expect(shown()).toBeNull();

    seesBranch.set('b1');
    await fixture.whenStable();
    expect(shown()!.textContent).toContain('studentLinks.page');
  });

  describe('a mark of another module', () => {
    const LABEL = 'studentMarks.missing';

    /** A mark that the readers of `seesBranch` may know. The test gives its answer. */
    async function openWithMark(branch: string) {
      const seesBranch = signal(branch);
      const answer = new Subject<boolean>();
      const asked: string[] = [];
      const mark: StudentMark = {
        key: 'missing',
        labelKey: LABEL,
        visible: (student) => computed(() => student()?.branchId === seesBranch()),
        carriedBy: () => (studentId) => (asked.push(studentId), answer),
      };
      const file = await open({ provide: STUDENT_MARKS, multi: true, useValue: [mark] });
      return { ...file, seesBranch, answer, asked };
    }

    it('shows beside the status when the student carries it', async () => {
      const { fixture, el, answer, asked } = await openWithMark('b1');
      expect(asked).toEqual(['s1']);
      expect(el.textContent).not.toContain(LABEL);
      answer.next(true);
      await fixture.whenStable();
      expect(el.querySelector('.meta')!.textContent).toContain(LABEL);
    });

    it('blocks nothing: what can be done on the file stays the same', async () => {
      const { fixture, el, answer } = await openWithMark('b1');
      const offered = () =>
        [...el.querySelectorAll('a, button, input, [role=tab]')].map(
          (c) => `${c.textContent!.trim()} ${c.matches(':disabled, [aria-disabled=true]')}`,
        );
      const before = offered();
      answer.next(true);
      await fixture.whenStable();
      expect(el.textContent).toContain(LABEL);
      expect(before.length).toBeGreaterThan(0);
      expect(offered()).toEqual(before);
    });

    it('does not show when the student does not carry it', async () => {
      const { fixture, el, answer } = await openWithMark('b1');
      answer.next(false);
      await fixture.whenStable();
      expect(el.textContent).not.toContain(LABEL);
    });

    it('is asked for only by someone who may know it', async () => {
      const { fixture, asked, seesBranch } = await openWithMark('b2');
      expect(asked).toEqual([]);
      seesBranch.set('b1');
      await fixture.whenStable();
      expect(asked).toEqual(['s1']);
    });

    it('is left out when it could not be read, and the file still shows', async () => {
      const { fixture, el, answer } = await openWithMark('b1');
      answer.error({ status: 503, code: 'unexpected' });
      await fixture.whenStable();
      expect(el.textContent).not.toContain(LABEL);
      expect(el.textContent).toContain('RA-1');
      expect(el.querySelector('[role=alert]')).toBeNull();
    });
  });
});
