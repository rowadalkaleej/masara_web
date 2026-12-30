import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Component, Provider, computed, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Translation, TranslocoTestingModule, provideTransloco } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  EffectiveSettingsService,
  STUDENT_ACTIONS,
  STUDENT_FILE_TABS,
  STUDENT_LINKS,
  STUDENT_MARKS,
  StudentAction,
  StudentFileTab,
  StudentLink,
  StudentMark,
  provideHttp,
  provideTheme,
} from '@core';
import { Observable, Subject, of } from 'rxjs';
import {
  EnrolmentStatus,
  GuardianItem,
  StudentDetails,
  SuspensionItem,
} from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { FileEnrolment } from './file-tabs';
import { StudentFile } from './student-file';

const student = {
  id: 's1',
  studentNumber: 'RA-1',
  branchId: 'b1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  // The page also receives the parts of the name, for its form.
  nameAr: { first: 'طالب', father: null, grandfather: null, family: null },
  nameEn: null,
  status: 'Active',
  leftAt: null,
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
  const open = (...contributed: Provider[]) => openFile(student, ...contributed);

  async function openFile(shown: StudentDetails, ...contributed: Provider[]) {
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
            student: () => of(shown),
            guardians: () => of([]),
            enrolments: () => of([]),
            nationalities: () => of([]),
            suspensions: () => of([]),
            relations: () => of({ guardians: [], siblings: [] }),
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

  it('has the name of the student as its title', async () => {
    const { el } = await open();
    expect(el.querySelector('h1')!.textContent.trim()).toBe('طالب');
  });

  it('says the name of the student once', async () => {
    const { el } = await openFile({ ...student, fullNameAr: 'سالم الحربي', fullNameEn: 'Salem' });
    expect(el.textContent.split('سالم الحربي')).toHaveLength(2);
    expect(el.textContent).not.toContain('Salem');
  });

  it('says the number of the student once', async () => {
    const { el } = await open();
    expect(el.textContent.split('RA-1')).toHaveLength(2);
  });

  describe('for who manages students', () => {
    const manager = {
      provide: AuthService,
      useValue: {
        isAuthenticated: () => true,
        permissions: () => new Set(),
        hasPermission: () => true,
        hasPermissionAny: () => true,
      },
    };

    it('changes the photo from the menu', async () => {
      const { fixture, el } = await open(manager);
      el.querySelector<HTMLElement>('[actions] [aria-haspopup=menu]')!.click();
      await fixture.whenStable();
      const button = [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')].find((b) =>
        b.textContent!.includes('students.file.photo'),
      )!;
      const opened = vi.fn((event: Event) => event.preventDefault());
      el.querySelector('input[type=file]')!.addEventListener('click', opened);
      button.click();
      expect(opened).toHaveBeenCalledOnce();
    });

    it('says that a student has no guardians among the relations', async () => {
      const { fixture, el } = await open(manager);
      [...el.querySelectorAll<HTMLElement>('[role=tab]')]
        .find((tab) => tab.textContent!.includes('students.tabs.relations'))!
        .click();
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(el.querySelector('app-file-relations app-data-table')!.textContent).toContain(
          'students.guardians.none',
        );
      });
    });
  });

  describe('the title bar', () => {
    const may = (...codes: string[]) => ({
      provide: AuthService,
      useValue: {
        isAuthenticated: () => true,
        permissions: () => new Set(),
        hasPermission: (code: string) => codes.includes(code),
        hasPermissionAny: (asked: readonly string[]) => asked.some((c) => codes.includes(c)),
      },
    });
    const linkTo = (key: string): StudentLink => ({
      ...{ key, labelKey: `studentLinks.${key}`, icon: 'forum' },
      route: (id) => `/${key}/${id}`,
      visible: () => signal(true),
    });
    const refer: StudentAction = {
      ...{ key: 'refer', labelKey: 'studentActions.refer', icon: 'edit', scope: 'other' },
      ...{ anyOf: ['other.send'], statuses: ['Active'], load: () => Promise.resolve(ReferStub) },
    };
    const contributed = (...links: string[]) => [
      { provide: STUDENT_LINKS, multi: true, useValue: links.map(linkTo) },
      { provide: STUDENT_ACTIONS, multi: true, useValue: [refer] },
    ];
    const textsOf = (root: ParentNode, selector: string) =>
      [...root.querySelectorAll(selector)].map((e) => e.textContent!.trim().replace(/\s+/g, ' '));
    const inBar = (el: HTMLElement) => textsOf(el, '[actions] :is(a, button)');

    it('has the ways to other pages, and everything else in a menu', async () => {
      const { fixture, el } = await open(
        may('other.send', 'students.students.manage', 'students.id_number.change'),
        contributed('one', 'two', 'three'),
      );
      expect(inBar(el)).toEqual([
        ...['studentLinks.one', 'studentLinks.two', 'studentLinks.three', 'common.more'],
      ]);
      el.querySelector<HTMLElement>('[actions] [aria-haspopup=menu]')!.click();
      await fixture.whenStable();
      expect(textsOf(document, '[mat-menu-item]')).toEqual([
        'studentActions.refer',
        'students.file.status',
        'students.file.photo',
        'students.idChange.title',
      ]);
    });

    it('has what another module adds beside the links while there is room, and no empty menu', async () => {
      const { el } = await open(may('other.send'), contributed('one'));
      expect(inBar(el)).toEqual(['studentLinks.one', 'studentActions.refer']);
    });
  });

  it('has something unsaved while the personal data is being changed', async () => {
    const { fixture, el } = await open({
      provide: AuthService,
      useValue: {
        isAuthenticated: () => true,
        permissions: () => new Set(),
        hasPermission: (code: string) => code === 'students.students.manage',
        hasPermissionAny: () => false,
      },
    });
    const press = async (selector: string, text: string) => {
      [...el.querySelectorAll<HTMLElement>(selector)]
        .find((e) => e.textContent!.includes(text))!
        .click();
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(el.querySelector('app-file-personal')).not.toBeNull();
      });
    };
    await press('[role=tab]', 'students.tabs.personal');
    await press('button', 'students.file.edit');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    const city = el.querySelector<HTMLInputElement>('#birthCity')!;
    city.value = 'جدة';
    city.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  describe('what the guardian can do', () => {
    async function tagsWhile(...suspensions: Partial<SuspensionItem>[]) {
      const guardian = {
        userId: 'g1',
        relation: 'Father',
        isPrimary: true,
        hasAccess: true,
        isAlive: true,
        parent: { fullName: 'خالد' },
      };
      const { el } = await open({
        provide: StudentsApi,
        useValue: {
          student: () => of(student),
          guardians: () => of([guardian]),
          enrolments: () => of([]),
          nationalities: () => of([]),
          suspensions: () => of(suspensions),
        },
      });
      return el.querySelector('app-guardian-card')!.textContent;
    }

    it('is to sign in and see the student', async () => {
      const lifted = { id: 'x1', reason: 'r', suspendedAt: '2026-12-01T08:00:00Z' };
      const tags = await tagsWhile({ ...lifted, endedAt: '2026-12-02T08:00:00Z' });
      expect(tags).toContain('students.guardians.hasAccess');
      expect(tags).not.toContain('students.guardians.noAccessWhileSuspended');
    });

    it('is not said while the student is suspended', async () => {
      const tags = await tagsWhile({
        id: 'x1',
        reason: 'r',
        suspendedAt: '2026-12-01T08:00:00Z',
        endedAt: null,
      });
      expect(tags).toContain('students.guardians.noAccessWhileSuspended');
      expect(tags).not.toContain('students.guardians.hasAccess');
    });
  });

  it('says "no guardians" in the overview only when that was read', async () => {
    const answers: Subject<GuardianItem[]>[] = [];
    const { fixture, el } = await open({
      provide: StudentsApi,
      useValue: {
        student: () => of(student),
        guardians: () => {
          const answer = new Subject<GuardianItem[]>();
          answers.push(answer);
          return answer;
        },
        enrolments: () => of([]),
        nationalities: () => of([]),
        suspensions: () => of([]),
      },
    });
    const overview = () => el.querySelector('.cards')!;
    expect(overview().querySelector('app-skeleton')).not.toBeNull();
    expect(overview().textContent).not.toContain('students.guardians.none');
    answers[0].error({ status: 503, code: 'unexpected' });
    await fixture.whenStable();
    expect(overview().querySelector('app-skeleton')).toBeNull();
    expect(overview().textContent).not.toContain('students.guardians.none');
    overview().querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await fixture.whenStable();
    answers[1].next([]);
    await fixture.whenStable();
    expect(overview().textContent).toContain('students.guardians.none');
  });

  it.each([
    { permissions: ['students.scores.view', 'students.relations.view'], grades: true },
    { permissions: ['students.results.approve'], grades: true },
    { permissions: ['students.relations.view'], grades: false },
    { permissions: [], grades: false },
  ])(
    'has the grades for who may read them, and opens the tab of a link: $permissions',
    async ({ permissions, grades }) => {
      const tab: StudentFileTab = {
        key: 'other',
        labelKey: 'tabs.other',
        anyOf: ['other.view'],
        scope: 'other',
        load: () => Promise.resolve(TabStub),
      };
      const { fixture, el } = await open(
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            permissions: () => new Set(),
            hasPermission: (code: string) => permissions.includes(code),
            hasPermissionAny: (codes: string[]) =>
              codes.some((code) => code === 'other.view' || permissions.includes(code)),
          },
        },
        { provide: STUDENT_FILE_TABS, multi: true, useValue: [tab] },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(convertToParamMap({ tab: 'other' })) },
        },
      );
      await fixture.whenStable();
      const tabs = [...el.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim());
      expect(tabs.includes('students.tabs.grades')).toBe(grades);
      expect(el.querySelector('[role=tab][aria-selected=true]')!.textContent).toContain(
        'tabs.other',
      );
    },
  );

  describe('the day the student left', () => {
    /** Riyadh is 3 hours ahead of UTC, so it was the next day there. */
    const left = {
      ...student,
      status: 'Withdrawn',
      leftAt: '2026-12-26T21:30:00Z',
    } as StudentDetails;

    it('shows beside the status, as the date on the clock of the school', async () => {
      const { el } = await openFile(left);
      const meta = el.querySelector('.meta')!.textContent;
      expect(meta).toContain('students.file.leftOn');
      expect(meta).toContain('27/12/2026');
    });

    it('is not mentioned for a student who has not left, or when it is not known', async () => {
      for (const s of [student, { ...left, leftAt: null }]) {
        const { el } = await openFile(s);
        expect(el.querySelector('.meta')!.textContent).not.toContain('students.file.leftOn');
        TestBed.resetTestingModule();
      }
    });
  });

  describe('the grade and group beside the status', () => {
    /** The enrolments come newest first. */
    async function shownFor(...statuses: EnrolmentStatus[]) {
      const enrolments = statuses.map((status, i) => ({
        id: `e${i}`,
        status,
        groupNameAr: `G${i}`,
      }));
      const { el } = await open({
        provide: StudentsApi,
        useValue: {
          student: () => of(student),
          guardians: () => of([]),
          enrolments: () => of(enrolments),
          nationalities: () => of([]),
          suspensions: () => of([]),
        },
      });
      return /G\d/.exec(el.querySelector('.meta')!.textContent)?.[0] ?? null;
    }

    it.each<{ shown: string | null; statuses: EnrolmentStatus[] }>([
      { shown: 'G1', statuses: ['Withdrawn', 'Enrolled', 'Completed'] },
      { shown: 'G0', statuses: ['Completed', 'Moved'] },
      { shown: null, statuses: ['Withdrawn', 'Completed'] },
      { shown: null, statuses: [] },
    ])('are $shown for $statuses', async ({ shown, statuses }) => {
      expect(await shownFor(...statuses)).toBe(shown);
    });
  });

  describe('the enrolment tab', () => {
    /** The names of the buttons for someone who may enrol. */
    async function offeredFor(...statuses: EnrolmentStatus[]) {
      TestBed.configureTestingModule({
        imports: [
          TranslocoTestingModule.forRoot({
            langs: { en: {} },
            translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          }),
        ],
        providers: [
          { provide: AuthService, useValue: { hasPermission: () => true } },
          {
            provide: StudentsApi,
            useValue: {
              enrolments: () => of(statuses.map((status, i) => ({ id: `e${i}`, status }))),
            },
          },
        ],
      });
      const fixture = TestBed.createComponent(FileEnrolment);
      fixture.componentRef.setInput('student', student);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      return [...el.querySelectorAll('button')].map(
        (b) => /actions\.(\w+)/.exec(b.textContent)?.[1],
      );
    }

    it('offers to enrol a student whose last year is completed, and nothing for that year', async () => {
      expect(await offeredFor('Completed')).toEqual(['enrol']);
    });

    it('offers to change the enrolment that runs, and not to enrol', async () => {
      expect(await offeredFor('Enrolled', 'Completed')).toEqual(['move', 'withdraw', 'transfer']);
    });
  });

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

  it('gives the student to a page that takes them as a query parameter', async () => {
    const link: StudentLink = {
      ...{ key: 'page', labelKey: 'studentLinks.page', icon: 'forum' },
      route: () => '/other',
      queryParams: (studentId) => ({ studentId }),
      visible: () => signal(true),
    };
    const { el } = await open({ provide: STUDENT_LINKS, multi: true, useValue: [link] });
    expect(el.querySelector('a[href="/other?studentId=s1"]')).not.toBeNull();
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

@Component({ selector: 'app-refer-stub', template: '' })
class ReferStub {}

@Component({ selector: 'app-tab-stub', template: '{{ studentId() }}' })
class TabStub {
  readonly studentId = input.required<string>();
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Opens the file while the texts of the module "other", which contributes to it, are held back. */
async function openWithoutTexts(contributed: Provider) {
  const texts = new Subject<Translation>();
  class Loader {
    getTranslation(path: string): Observable<Translation> {
      return path === 'other/en' ? texts : of({});
    }
  }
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
      contributed,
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
  const arrive = async () => {
    texts.next({});
    texts.complete();
    await settle();
    fixture.detectChanges();
  };
  return { fixture, el: fixture.nativeElement as HTMLElement, arrive };
}

describe('an action of another module on the student file', () => {
  it('opens its dialog once the texts of that module are there', async () => {
    const action: StudentAction = {
      key: 'refer',
      labelKey: 'studentActions.refer',
      icon: 'edit',
      anyOf: ['other.send'],
      statuses: ['Active'],
      scope: 'other',
      load: () => Promise.resolve(ReferStub),
    };
    const { el, arrive } = await openWithoutTexts({
      provide: STUDENT_ACTIONS,
      multi: true,
      useValue: [action],
    });
    const button = [...el.querySelectorAll('button')].find((b) =>
      b.textContent!.includes('studentActions.refer'),
    )!;
    button.click();
    await settle();
    expect(document.querySelector('app-refer-stub')).toBeNull();

    await arrive();
    expect(document.querySelector('app-refer-stub')).not.toBeNull();
  });
});

describe('a tab of another module on the student file', () => {
  it('shows what is in it once the texts of that module are there', async () => {
    const tab: StudentFileTab = {
      key: 'other',
      labelKey: 'studentTabs.other',
      anyOf: ['other.send'],
      scope: 'other',
      load: () => Promise.resolve(TabStub),
    };
    const { fixture, el, arrive } = await openWithoutTexts({
      provide: STUDENT_FILE_TABS,
      multi: true,
      useValue: [tab],
    });
    [...el.querySelectorAll<HTMLElement>('[role=tab]')]
      .find((t) => t.textContent!.includes('studentTabs.other'))!
      .click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('app-extension-outlet')).not.toBeNull();
    });
    await settle();
    fixture.detectChanges();
    expect(el.querySelector('app-tab-stub')).toBeNull();

    await arrive();
    expect(el.querySelector('app-tab-stub')!.textContent).toBe('s1');
  });
});
