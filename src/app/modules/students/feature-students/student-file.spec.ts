import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Component, Provider, computed, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Translation, TranslocoTestingModule, provideTransloco } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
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
import { BehaviorSubject, EMPTY, Observable, Subject, of, throwError } from 'rxjs';
import {
  EnrolmentStatus,
  GuardianItem,
  StudentDetails,
  SuspensionItem,
  YearResults,
} from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StudentFile } from './student-file';
import { canBePressed, expectFocusNotNowOn } from '@shared/testing';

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

/** What the file reads of the student, when nothing is there. */
const reads = {
  student: () => of({ ...student }),
  guardians: () => of([]),
  enrolments: () => of([]),
  results: () => of([]),
  suspensions: () => of([]),
  history: () => of({ items: [], page: 1, pageSize: 1, totalCount: 0 }),
  listNames: () => of([]),
  nationalities: () => of([]),
  relations: () => of({ guardians: [], siblings: [] }),
};

describe('the student file', () => {
  /** Opens the file of student s1, of branch b1, with what other modules contribute to it. */
  const open = (...contributed: Provider[]) => openFile(student, ...contributed);

  async function openFile(shown: StudentDetails, ...contributed: Provider[]) {
    const file = await create(shown, ...contributed);
    expect(file.el.textContent).toContain('RA-1');
    return file;
  }

  async function create(shown: StudentDetails, ...contributed: Provider[]) {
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
            permissionsBranchId: () => 'b1',
            hasPermissionAny: () => false,
          },
        },
        {
          provide: StudentsApi,
          useValue: { ...reads, student: () => of(shown) },
        },
        contributed,
      ],
    });
    // The student is of the branch that the user works in.
    TestBed.inject(BranchContextService).setActiveBranch('b1');
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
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
        permissionsBranchId: () => 'b1',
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

    it('saves the photo that was chosen', async () => {
      const setPhoto = vi.fn(() => of(undefined));
      const { el } = await open(manager, {
        provide: StudentsApi,
        useValue: { ...reads, student: () => of(student), setPhoto },
      });
      const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
      const photo = new File(['x'], 'photo.png', { type: 'image/png' });
      Object.defineProperty(input, 'files', { value: [photo] });
      input.dispatchEvent(new Event('change'));
      expect(setPhoto).toHaveBeenCalledExactlyOnceWith('s1', photo);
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
        permissionsBranchId: () => 'b1',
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

    it('keeps the action of another module apart from its own, whatever its key is', async () => {
      const { fixture, el } = await open(may('other.send', 'students.students.manage'), [
        contributed('one', 'two', 'three')[0],
        { provide: STUDENT_ACTIONS, multi: true, useValue: [{ ...refer, key: 'status' }] },
      ]);
      el.querySelector<HTMLElement>('[actions] [aria-haspopup=menu]')!.click();
      await fixture.whenStable();
      const items = [...document.querySelectorAll('[mat-menu-item]')];
      expect(items.map((item) => item.getAttribute('aria-haspopup'))).toEqual([
        null, // the action
        'menu', // the statuses
        null, // the photo
      ]);
    });

    it('has what another module adds beside the links while there is room, and no empty menu', async () => {
      const { el } = await open(may('other.send'), contributed('one'));
      expect(inBar(el)).toEqual(['studentLinks.one', 'studentActions.refer']);
    });

    it('has one button beside the menu on a phone, and the others first in it', async () => {
      const width = new BehaviorSubject({ matches: true });
      const { fixture, el } = await open(may('other.send', 'students.students.manage'), [
        ...contributed('one', 'two'),
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (query: string) => (query === '(max-width: 639.98px)' ? width : EMPTY),
          },
        },
      ]);
      expect(inBar(el)).toEqual(['studentLinks.one', 'common.more']);
      el.querySelector<HTMLElement>('[actions] [aria-haspopup=menu]')!.click();
      await fixture.whenStable();
      expect(textsOf(document, '[mat-menu-item]')).toEqual([
        'studentLinks.two',
        'studentActions.refer',
        'students.file.status',
        'students.file.photo',
      ]);
      document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
      await fixture.whenStable();

      // The phone is turned.
      width.next({ matches: false });
      await fixture.whenStable();
      expect(inBar(el)).toEqual([
        ...['studentLinks.one', 'studentLinks.two', 'studentActions.refer', 'common.more'],
      ]);
    });
  });

  describe('the nationality in the overview', () => {
    const jordan = { id: 'n1', nameAr: 'الأردن', nameEn: 'Jordan' };

    async function shown(
      nationalityId: string | null,
      listNames: () => Observable<(typeof jordan)[]>,
    ) {
      const { el } = await create(student, {
        provide: StudentsApi,
        useValue: {
          ...reads,

          student: () => of({ ...student, nationalityId }),
          listNames,
        },
      });
      const label = [...el.querySelectorAll('dt')].find((dt) =>
        dt.textContent.includes('students.fields.nationality'),
      )!;
      return label.nextElementSibling!.textContent!.trim();
    }

    it('has its name, also when it is no longer active', async () => {
      expect(await shown('n1', () => of([jordan]))).toBe('الأردن');
    });

    it('is empty only when none is recorded', async () => {
      expect(await shown(null, () => of([]))).toBe('—');
    });

    it('is nothing until the answer is there, and says when there is no name', async () => {
      expect(await shown('n1', () => new Subject())).toBe('');
      TestBed.resetTestingModule();
      const failed = throwError(() => ({ status: 503, code: 'unexpected' }));
      expect(await shown('n1', () => failed)).toBe('audit.nameUnavailable');
      TestBed.resetTestingModule();
      expect(await shown('n1', () => of([]))).toBe('audit.gone');
    });
  });

  describe('that could not be read', () => {
    const unavailable = { status: 503, code: 'unexpected' };
    const CHANGES_FILE = ['students.students.manage', 'students.id_number.change'];

    async function openRead() {
      const answers: Subject<StudentDetails>[] = [];
      const { fixture, el } = await create(
        student,
        {
          provide: StudentsApi,
          useValue: {
            ...reads,

            setStatus: () => of(student),
            student: () => {
              answers.push(new Subject());
              return answers.at(-1)!;
            },
          },
        },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            permissions: () => new Set(),
            permissionsBranchId: () => 'b1',
            hasPermissionAny: (codes: string[]) => codes.some((c) => CHANGES_FILE.includes(c)),
          },
        },
      );
      const settle = () => fixture.whenStable();
      return {
        ...{ fixture, el, answers, settle },
        press: async (root: ParentNode, selector: string, text: string) => {
          [...root.querySelectorAll<HTMLElement>(selector)]
            .find((e) => e.textContent.includes(text))!
            .click();
          await settle();
        },
        retry: async () => {
          el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
          await settle();
        },
      };
    }

    it('says so and tries again, and says "not found" only when the API does', async () => {
      const { el, answers, settle, retry } = await openRead();
      expect(el.querySelector('app-skeleton')).not.toBeNull();
      answers[0].error(unavailable);
      await settle();
      expect(el.textContent).not.toContain('students.file.notFound');
      expect(el.querySelector('app-skeleton')).toBeNull();
      await retry();
      answers[1].error({ status: 404, code: 'students.student.not_found' });
      await settle();
      expect(el.querySelector('app-load-failed')).toBeNull();
      expect(el.textContent).toContain('students.file.notFound');
    });

    it('stays as it was after a change, with the form that is open', async () => {
      const { fixture, el, answers, settle, press, retry } = await openRead();
      answers[0].next(student);
      await settle();
      await press(el, '[role=tab]', 'students.tabs.personal');
      await vi.waitFor(async () => {
        await settle();
        expect(el.querySelector('app-file-personal button')).not.toBeNull();
      });
      await press(el, 'button', 'students.file.edit');
      const city = el.querySelector<HTMLInputElement>('#birthCity')!;
      city.value = 'جدة';
      city.dispatchEvent(new Event('input'));

      await press(el, '[actions] [aria-haspopup=menu]', 'common.more');
      await press(document, '[mat-menu-item]', 'students.file.status');
      await press(document, '[mat-menu-item]', 'students.statuses.Withdrawn');
      answers[1].error(unavailable);
      await settle();
      expect(el.textContent).not.toContain('students.file.notFound');
      expect(el.querySelector('h1')!.textContent.trim()).toBe('طالب');
      expect(el.querySelector<HTMLInputElement>('#birthCity')!.value).toBe('جدة');
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);

      await retry();
      answers[2].next({ ...student, status: 'Withdrawn' } as StudentDetails);
      await settle();
      expect(el.querySelector('app-load-failed')).toBeNull();
      expect(el.querySelector('.meta')!.textContent).toContain('students.statuses.Withdrawn');
      expect(el.querySelector<HTMLInputElement>('#birthCity')!.value).toBe('جدة');
    });

    it('says in the menu which status is the current one, and does not set it again', async () => {
      const { el, answers, settle, press } = await openRead();
      answers[0].next(student);
      await settle();
      await press(el, '[actions] [aria-haspopup=menu]', 'common.more');
      await press(document, '[mat-menu-item]', 'students.file.status');
      const current = [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')].find((b) =>
        b.textContent.includes(`students.statuses.${student.status}`),
      )!;
      current.focus();
      current.click();
      await settle();
      expect(answers).toHaveLength(1);
      expectFocusNotNowOn(`students.statuses.${student.status}`, 'students.file.isCurrentStatus');
    });

    it('changes the ID only once the file is read again, or could not be', async () => {
      const { el, answers, settle, press, retry } = await openRead();
      answers[0].next(student);
      await settle();
      const menu = () => press(el, '[actions] [aria-haspopup=menu]', 'common.more');
      const changeId = () =>
        [...document.querySelectorAll<HTMLButtonElement>('[mat-menu-item]')].find((b) =>
          b.textContent.includes('students.idChange.title'),
        )!;
      await menu();
      await press(document, '[mat-menu-item]', 'students.file.status');
      await press(document, '[mat-menu-item]', 'students.statuses.Withdrawn');
      await menu();
      expect(canBePressed(changeId())).toBe(false);
      answers[1].error(unavailable);
      await settle();
      expect(canBePressed(changeId())).toBe(true);

      await retry();
      expect(canBePressed(changeId())).toBe(false);
      answers[2].next(student);
      await settle();
      expect(canBePressed(changeId())).toBe(true);
    });

    it('does not show the student before', async () => {
      const { fixture, el, answers, settle } = await openRead();
      answers[0].next(student);
      await settle();
      fixture.componentRef.setInput('id', 's2');
      await settle();
      answers[1].error(unavailable);
      await settle();
      expect(el.textContent).not.toContain('RA-1');
      expect(el.querySelector('app-load-failed')).not.toBeNull();
    });
  });

  it('has something unsaved while the personal data is being changed', async () => {
    const { fixture, el } = await open({
      provide: AuthService,
      useValue: {
        isAuthenticated: () => true,
        permissions: () => new Set(),
        permissionsBranchId: () => 'b1',
        hasPermissionAny: (codes: string[]) => codes.includes('students.students.manage'),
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
    const guardian = {
      userId: 'g1',
      relation: 'Father',
      isPrimary: true,
      hasAccess: true,
      isAlive: true,
      parent: { fullName: 'خالد' },
    };
    const lifted = { id: 'x1', reason: 'r', suspendedAt: '2026-12-01T08:00:00Z' };
    const stands = { ...lifted, endedAt: null };

    async function openWith(suspensions: () => Observable<Partial<SuspensionItem>[]>) {
      const { fixture, el } = await open(
        {
          provide: StudentsApi,
          useValue: {
            ...reads,

            guardians: () => of([guardian]),
            setStatus: () => of(student),
            suspensions,
          },
        },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            permissions: () => new Set(),
            permissionsBranchId: () => 'b1',
            hasPermissionAny: (codes: string[]) => codes.includes('students.students.manage'),
          },
        },
      );
      return { fixture, el, tags: () => el.querySelector('app-guardian-card')!.textContent };
    }
    const tagsWhile = async (...suspensions: Partial<SuspensionItem>[]) =>
      (await openWith(() => of(suspensions))).tags();

    it('is not said while the suspensions load, nor when they could not be read', async () => {
      const answers: Subject<Partial<SuspensionItem>[]>[] = [];
      const { fixture, el, tags } = await openWith(() => {
        answers.push(new Subject());
        return answers.at(-1)!;
      });
      expect(tags()).toContain('خالد');
      expect(tags()).not.toMatch(/hasAccess|noAccess/);
      answers[0].error({ status: 503, code: 'unexpected' });
      await fixture.whenStable();
      expect(tags()).not.toMatch(/hasAccess|noAccess/);
      el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
      answers[1].next([stands]);
      await fixture.whenStable();
      expect(tags()).toContain('students.guardians.noAccessWhileSuspended');
    });

    it('stays while the file is read again after a change', async () => {
      const answers: Subject<Partial<SuspensionItem>[]>[] = [];
      const { fixture, el, tags } = await openWith(() => {
        answers.push(new Subject());
        return answers.at(-1)!;
      });
      answers[0].next([stands]);
      await fixture.whenStable();
      const press = async (root: ParentNode, selector: string, text: string) => {
        [...root.querySelectorAll<HTMLElement>(selector)]
          .find((e) => e.textContent.includes(text))!
          .click();
        await fixture.whenStable();
      };
      await press(el, '[actions] [aria-haspopup=menu]', 'common.more');
      await press(document, '[mat-menu-item]', 'students.file.status');
      await press(document, '[mat-menu-item]', 'students.statuses.Withdrawn');
      expect(answers).toHaveLength(2);
      expect(tags()).toContain('students.guardians.noAccessWhileSuspended');
      expect(el.querySelector('app-suspensions')).not.toBeNull();
    });

    it('is to sign in and see the student', async () => {
      const tags = await tagsWhile({ ...lifted, endedAt: '2026-12-02T08:00:00Z' });
      expect(tags).toContain('students.guardians.hasAccess');
      expect(tags).not.toContain('students.guardians.noAccessWhileSuspended');
    });

    it('is not said while the student is suspended', async () => {
      const tags = await tagsWhile(stands);
      expect(tags).toContain('students.guardians.noAccessWhileSuspended');
      expect(tags).not.toContain('students.guardians.hasAccess');
    });
  });

  it('says "no guardians" in the overview only when that was read', async () => {
    const answers: Subject<GuardianItem[]>[] = [];
    const { fixture, el } = await open({
      provide: StudentsApi,
      useValue: {
        ...reads,

        guardians: () => {
          const answer = new Subject<GuardianItem[]>();
          answers.push(answer);
          return answer;
        },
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

  describe('the grades', () => {
    const tab: StudentFileTab = {
      key: 'other',
      labelKey: 'tabs.other',
      anyOf: ['other.view'],
      scope: 'other',
      load: () => Promise.resolve(TabStub),
    };
    /** For somebody who came by a link to a tab of another module. */
    async function openTabs(
      results: () => Observable<YearResults[]>,
      relations: () => Observable<unknown> = reads.relations,
    ) {
      const { fixture, el } = await open(
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            permissions: () => new Set(),
            permissionsBranchId: () => 'b1',
            hasPermissionAny: (codes: string[]) => codes.includes('other.view'),
          },
        },
        {
          provide: StudentsApi,
          useValue: { ...reads, results, relations },
        },
        { provide: STUDENT_FILE_TABS, multi: true, useValue: [tab] },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(convertToParamMap({ tab: 'other' })) },
        },
      );
      const settle = async () => {
        await fixture.whenStable();
        await new Promise<void>((resolve) => setTimeout(resolve));
        await fixture.whenStable();
      };
      await settle();
      const tabs = () => [...el.querySelectorAll<HTMLElement>('[role=tab]')];
      return {
        el,
        settle,
        names: () => tabs().map((t) => t.textContent.trim()),
        opened: () =>
          tabs()
            .find((t) => t.ariaSelected === 'true')!
            .textContent.trim(),
        go: async (name: string) => {
          tabs()
            .find((t) => t.textContent.includes(name))!
            .click();
          await settle();
        },
      };
    }
    const GRADES = 'students.tabs.grades';
    const refused = (status: number) => () => throwError(() => ({ status, code: 'x' }));

    it.each([
      { answer: 'given', read: () => of([]), shown: true },
      { answer: 'not found', read: refused(404), shown: false },
      { answer: 'forbidden', read: refused(403), shown: false },
      { answer: 'unavailable', read: refused(503), shown: true },
    ])(
      'have a tab as the API answers, as the relations do, and the tab of a link opens: $answer',
      async ({ read, shown }) => {
        const RELATIONS = 'students.tabs.relations';
        const grades = await openTabs(read);
        expect([GRADES, RELATIONS].map((tab) => grades.names().includes(tab))).toEqual([
          ...[shown, true],
        ]);
        expect(grades.opened()).toBe('tabs.other');
        TestBed.resetTestingModule();
        const { names, opened } = await openTabs(() => of([]), read);
        expect([GRADES, RELATIONS].map((tab) => names().includes(tab))).toEqual([true, shown]);
        expect(opened()).toBe('tabs.other');
      },
    );

    it('come late without moving anybody to another tab', async () => {
      const answer = new Subject<YearResults[]>();
      const { names, opened, settle, go } = await openTabs(() => answer);
      expect(names()).not.toContain(GRADES);
      expect(opened()).toBe('tabs.other');
      await go('students.tabs.previousSchools');
      answer.next([]);
      await settle();
      expect(names()).toContain(GRADES);
      expect(opened()).toBe('students.tabs.previousSchools');
      await go('tabs.other');
      expect(opened()).toBe('tabs.other');
    });

    it('stay open while they are read again after a failure', async () => {
      const answers: Subject<YearResults[]>[] = [];
      const { el, opened, settle, go } = await openTabs(() => {
        const answer = new Subject<YearResults[]>();
        answers.push(answer);
        return answer;
      });
      answers[0].error({ status: 503, code: 'unexpected' });
      await settle();
      await go(GRADES);
      el.querySelector<HTMLButtonElement>('app-file-grades app-load-failed button')!.click();
      await settle();
      expect(opened()).toBe(GRADES);
      answers[1].next([]);
      await settle();
      expect(el.querySelector('app-file-grades')!.textContent).toContain('students.results.none');
    });
  });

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
          ...reads,

          enrolments: () => of(enrolments),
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
          permissionsBranchId: () => 'b1',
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
  TestBed.inject(BranchContextService).setActiveBranch('b1');
  const fixture = TestBed.createComponent(StudentFile);
  fixture.componentRef.setInput('id', 's1');
  fixture.detectChanges();
  TestBed.inject(HttpTestingController)
    .match((r) => r.url.endsWith('/students/s1'))
    .forEach((r) =>
      r.flush({
        id: 's1',
        branchId: 'b1',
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
