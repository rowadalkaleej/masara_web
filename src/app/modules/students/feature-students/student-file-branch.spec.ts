import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import {
  APP_CONFIG,
  AuthService,
  DEFINITION_TYPES,
  EffectiveSettingsService,
  LanguageService,
  NotificationService,
  STUDENT_ACTIONS,
  STUDENT_FILE_TABS,
  provideHttp,
  provideTheme,
} from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ConfirmService } from '@shared';
import { SP } from '../data-access/permissions';
import { BASE, hands, pageOf } from '../feature-erasure/testing';
import { PERMISSIONS, answerAccess, signIn } from '../testing';
import { StudentFile } from './student-file';

const HISTORY = `${BASE}/s1/history`;
const RELATIONS = `${BASE}/s1/relations`;

const definition = (name: string) => ({
  ...{ type: `education.${name}`, api: `/education/${name}s`, route: `/education/${name}s` },
  labelKey: name,
});
const [grade, program] = ['grade', 'program'].map(definition);

@Component({ template: 'from another module' })
class Contributed {}

/** The user works in Riyadh (`ruh`) and follows a link to a student of Jeddah (`jed`), where they have other roles. */
describe('the file of a student of another branch', () => {
  async function open({
    active = [] as string[],
    own = undefined as string[] | undefined,
    ofBranch = 'jed',
    status = 'Active',
    answers = {} as Record<string, unknown>,
    /** The status that an address fails with. */
    failures = {} as Record<string, number>,
  } = {}) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: EffectiveSettingsService,
          useValue: {
            timeZone: () => 'Asia/Riyadh',
            dateFormat: () => 'dd/MM/yyyy',
            calendar: () => 'gregorian',
          },
        },
        { provide: DEFINITION_TYPES, multi: true, useValue: [grade, program] },
        { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
        {
          provide: STUDENT_FILE_TABS,
          multi: true,
          useValue: [
            {
              ...{ key: 'other', labelKey: 'tabs.other', scope: 'other', anyOf: ['other.view'] },
              load: () => Promise.resolve(Contributed),
            },
          ],
        },
        {
          provide: STUDENT_ACTIONS,
          multi: true,
          useValue: [
            {
              ...{ key: 'refer', labelKey: 'actions.refer', scope: 'other', icon: 'edit' },
              ...{ anyOf: ['other.send'], statuses: ['Active'] },
              load: () => Promise.resolve(Contributed),
            },
          ],
        },
      ],
    });
    await TestBed.inject(LanguageService).use('en');
    const http = TestBed.inject(HttpTestingController);
    await signIn(active);

    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    const el = fixture.nativeElement as HTMLElement;
    const on = hands(
      http,
      () => el,
      () => fixture.detectChanges(),
    );
    const student = {
      ...{ id: 's1', studentNumber: 'RA-1', branchId: ofBranch, status },
      ...{ fullNameAr: 'سالم خالد', fullNameEn: 'Salem Khaled', dateOfBirth: '2016-03-10' },
      ...{ idType: 'NationalId', idNumber: '1', hasPhoto: false, previousSchools: [] },
      ...{ address: {}, passport: {}, social: {}, noor: {} },
    };
    const given: Record<string, unknown> = {
      [`${BASE}/s1`]: student,
      [RELATIONS]: { guardians: [], family: null, siblings: [] },
      [`${BASE}/erasure-requests`]: pageOf(),
      [HISTORY]: pageOf(),
      ...answers,
    };
    /** The branch that each request was for, by its method and address. */
    const branches: Record<string, string | null> = {};
    /** Answers whatever is read, but for the permissions. */
    const read = async () => {
      for (let i = 0; i < 4; i++) {
        await on.settle();
        for (const r of http.match((q) => q.method === 'GET' && q.url !== PERMISSIONS)) {
          const { url, headers } = r.request;
          if (r.cancelled) continue;
          branches[url] = headers.get('X-Branch-Id');
          if (failures[url]) r.flush(null, { status: failures[url], statusText: 'Failed' });
          else r.flush((given[url] ?? []) as object);
        }
      }
      await on.settle();
    };
    await read();
    const permissions = () => http.expectOne((r) => r.url === PERMISSIONS);
    if (own) {
      permissions().flush({ branchId: ofBranch, permissions: own });
      await read();
    }
    const tab = (name: string) =>
      [...el.querySelectorAll<HTMLElement>('[role=tab]')].find((t) =>
        t.textContent!.includes(name),
      );
    return {
      ...{ ...on, el, http, branches, read, permissions },
      hasTab: (name: string) => !!tab(name),
      openTab: async (name: string) => {
        tab(name)!.click();
        await read();
      },
      /** The branch of the one request that changes something at this address. */
      changes: async (url: string) => {
        const { request } = await on.sent(url);
        return request.headers.get('X-Branch-Id');
      },
    };
  }

  const MANAGES = [SP.studentsManage, SP.studentsSuspend, SP.auditView, 'other.view', 'other.send'];

  it('offers what the roles in the branch of the student allow', async () => {
    const { el, hasTab, offered, openTab, button } = await open({
      own: [...MANAGES, SP.parentsManage, SP.enrolmentsManage],
    });
    expect(await offered()).toEqual([
      ...['students.file.status', 'students.file.photo', 'students.suspension.action'],
    ]);
    expect(el.querySelector('[actions]')!.textContent).toContain('actions.refer');
    expect(hasTab('students.tabs.history')).toBe(true);
    expect(hasTab('tabs.other')).toBe(true);
    await openTab('students.tabs.personal');
    expect(button('students.file.edit')).toBeDefined();
    await openTab('students.tabs.family');
    expect(button('students.guardians.add')).toBeDefined();
    await openTab('students.tabs.enrolment');
    expect(button('students.enrolment.actions.enrol')).toBeDefined();
    await openTab('students.tabs.previousSchools');
    expect(button('students.previousSchools.add')).toBeDefined();
  });

  it('offers nothing of what only the roles in the active branch allow', async () => {
    const { el, hasTab, openTab, button } = await open({
      active: [...MANAGES, SP.parentsManage, SP.enrolmentsManage],
      own: [SP.studentsView],
    });
    expect(el.querySelector('[actions] :is(a, button)')).toBeNull();
    expect(hasTab('students.tabs.history')).toBe(false);
    expect(hasTab('tabs.other')).toBe(false);
    await openTab('students.tabs.personal');
    expect(button('students.file.edit')).toBeUndefined();
    await openTab('students.tabs.family');
    expect(button('students.guardians.add')).toBeUndefined();
    await openTab('students.tabs.enrolment');
    expect(button('students.enrolment.actions.enrol')).toBeUndefined();
    await openTab('students.tabs.previousSchools');
    expect(button('students.previousSchools.add')).toBeUndefined();
  });

  it('offers nothing until the roles there are known, and says when they could not be read', async () => {
    const { el, permissions, settle, hasTab } = await open({ active: MANAGES });
    const offers = () => !!el.querySelector('[actions] button') || hasTab('students.tabs.history');
    expect(el.textContent).toContain('RA-1');
    expect(offers()).toBe(false);
    const asked = permissions();
    expect(asked.request.headers.get('X-Branch-Id')).toBe('jed');
    asked.flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(offers()).toBe(false);
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    permissions().flush({ branchId: 'jed', permissions: MANAGES });
    await settle();
    expect(offers()).toBe(true);
    expect(el.querySelector('app-load-failed')).toBeNull();
  });

  it('offers what the roles there allow by now, when the access of the user is read again', async () => {
    const { http, offered, hasTab, permissions, settle } = await open({ own: MANAGES });
    const reload = async (branches?: string[]) => {
      const loaded = TestBed.inject(AuthService).loadAccess();
      await answerAccess(http, [], branches);
      await loaded;
      await settle();
    };
    await reload();
    expect(hasTab('students.tabs.history')).toBe(true);
    permissions().flush({ branchId: 'jed', permissions: [SP.idNumberChange] });
    await settle();
    expect(await offered()).toEqual(['students.idChange.title']);
    expect(hasTab('students.tabs.history')).toBe(false);

    // What is known stays when it cannot be read again.
    await reload();
    permissions().flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(await offered()).toEqual(['students.idChange.title']);
  });

  it('offers nothing, and nothing to try again, once the user has no role there', async () => {
    const { el, http, permissions, settle } = await open({ own: MANAGES });
    const loaded = TestBed.inject(AuthService).loadAccess();
    await answerAccess(http, MANAGES, ['ruh']);
    await loaded;
    await settle();
    permissions().flush(
      { code: 'identity.scope.branch_not_accessible' },
      { status: 403, statusText: 'Forbidden' },
    );
    await settle();
    expect(el.textContent).toContain('RA-1');
    expect(el.querySelector('[actions] :is(a, button), app-load-failed')).toBeNull();
  });

  it('goes by the roles of the student’s branch all the time while the user switches to it', async () => {
    const { offered, permissions, settle, http } = await open({
      active: [SP.idNumberChange],
      own: [SP.studentsManage],
    });
    const there = ['students.file.status', 'students.file.photo'];
    const switched = TestBed.inject(AuthService).switchBranch('jed');
    await settle();
    expect(await offered()).toEqual(there);
    permissions().flush({ branchId: 'jed', permissions: [SP.studentsManage] });
    await switched;
    await settle();
    expect(await offered()).toEqual(there);
    http.expectNone((r) => r.url === PERMISSIONS);
  });

  it('asks for no roles when the student is of the active branch', async () => {
    const { http, offered } = await open({ active: [SP.idNumberChange], ofBranch: 'ruh' });
    http.expectNone((r) => r.url === PERMISSIONS);
    expect(await offered()).toEqual(['students.idChange.title']);
  });

  it('has the Relations tab when the API gives the relations', async () => {
    const given = await open({ own: [] });
    expect(given.hasTab('students.tabs.relations')).toBe(true);
    TestBed.resetTestingModule();
    const { hasTab } = await open({
      active: [SP.relationsView],
      own: [],
      failures: { [RELATIONS]: 404 },
    });
    expect(hasTab('students.tabs.relations')).toBe(false);
  });

  describe('the result of a year', () => {
    const EVERY = [SP.scoresEnter, SP.resultsApprove];
    const result = { enrolmentId: 'e1', status: 'Draft', publishedAt: null, version: 4 };
    const year = {
      ...{ enrolmentId: 'e1', branchId: 'jed', gradeNameAr: 'الصف', gradeNameEn: 'Grade' },
      ...{ terms: [], subjects: [], calculated: {}, result },
    };
    const openGrades = async (active: string[], own: string[]) => {
      const file = await open({ active, own, answers: { [`${BASE}/s1/results`]: [year] } });
      await file.openTab('students.tabs.grades');
      return file;
    };

    it('is saved and approved by who may approve there', async () => {
      const { press, dialog, changes, http, settle } = await openGrades([], [SP.resultsApprove]);
      await press('students.results.yearResult');
      await press('common.save', dialog());
      const saved = http.expectOne({ method: 'PUT', url: `${BASE}/enrolments/e1/year-result` });
      expect(saved.request.headers.get('If-Match')).toBe('"4"');
      saved.flush({ ...result, version: 5 });
      await settle();
      await press('students.scores.approve', dialog());
      await changes(`${BASE}/enrolments/e1/year-result/approve`);
    });

    // The API saves it for who may approve it, and refuses who only enters scores.
    it.each([
      ['may enter scores there', [SP.scoresEnter]],
      ['has neither permission there', []],
    ])('is only read by who %s', async (_, own) => {
      const { el, button } = await openGrades(EVERY, own);
      expect(el.querySelector('app-file-grades')!.textContent).toContain('Grade');
      expect(button('students.results.yearResult')).toBeUndefined();
    });
  });

  it('is suspended in the branch of the student', async () => {
    const { choose, type, submit, changes, read } = await open({ own: [SP.studentsSuspend] });
    await choose('students.suspension.action');
    await type('#suspension-reason', 'x');
    await submit();
    expect(await changes(`${BASE}/s1/suspension`)).toBe('jed');
    await read();
  });

  it('is given back its access in the branch of the student', async () => {
    const { choose, changes } = await open({
      own: [SP.studentsSuspend],
      status: 'Suspended',
      answers: { [`${BASE}/s1/suspensions`]: [{ id: 'x1', reason: 'r', endedAt: null }] },
    });
    await choose('students.suspension.lift');
    expect(await changes(`${BASE}/s1/suspension/lift`)).toBe('jed');
  });

  it('reads and records what belongs to an erasure in the branch of the student', async () => {
    const own = [SP.erasureRequest, SP.erasureDecide];
    const { branches, choose, tick, submit, changes, read } = await open({ own });
    expect(branches[`${BASE}/erasure-requests`]).toBe('jed');
    expect(branches[`${BASE}/erasure-holds`]).toBe('jed');
    await choose('erasure.request.record');
    await read();
    await tick('input[value=Student]');
    await submit();
    expect(await changes(`${BASE}/s1/erasure-requests`)).toBe('jed');
  });

  it('is put on hold and taken off it in the branch of the student', async () => {
    const own = [SP.erasureDecide];
    const free = await open({ own });
    await free.choose('erasure.hold.action');
    await free.tick('input[value=CourtCase]');
    await free.submit();
    expect(await free.changes(`${BASE}/s1/erasure-hold`)).toBe('jed');
    TestBed.resetTestingModule();
    const held = await open({
      own,
      answers: { [`${BASE}/erasure-holds`]: [{ reason: 'CourtCase' }] },
    });
    await held.choose('erasure.hold.lift');
    expect(await held.changes(`${BASE}/s1/erasure-hold/lift`)).toBe('jed');
  });

  it('has the history in its tab for who may read it in the branch of the student', async () => {
    const renamed = {
      ...{ id: 'r1', timestamp: '2026-12-30T10:00:00Z', action: 'Update', entityName: 'Student' },
      ...{ oldValues: { BirthCity: 'Dammam' }, newValues: { BirthCity: 'Jubail' } },
      ...{ userEmail: 'sara@school.test', changedColumns: ['BirthCity'] },
    };
    const { openTab, el } = await open({
      own: [SP.auditView],
      answers: { [HISTORY]: pageOf(renamed) },
    });
    await openTab('students.tabs.history');
    const table = el.querySelector('app-audit-table')!;
    for (const text of ['sara@school.test', 'Dammam', 'Jubail'])
      expect(table.textContent).toContain(text);
  });

  it.each([403, 404])('has no History tab when the API refuses the history: %i', async (status) => {
    const failures = { [HISTORY]: status };
    const { el, hasTab } = await open({ own: [SP.auditView], failures });
    expect(hasTab('students.tabs.history')).toBe(false);
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });

  it('leaves out the History tab when the API refuses the history while the file is open', async () => {
    const failures: Record<string, number> = {};
    const { el, hasTab, openTab } = await open({ own: [SP.auditView], failures });
    // The student moves to another branch before the tab is opened.
    failures[HISTORY] = 404;
    await openTab('students.tabs.history');
    expect(hasTab('students.tabs.history')).toBe(false);
    expect(el.querySelector('[role=tab][aria-selected=true]')!.textContent).toContain(
      'students.tabs.overview',
    );
    expect(el.querySelector('app-audit-table, app-load-failed')).toBeNull();
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });

  it('has no History tab for a past suspension either, without the permission for it', async () => {
    const { el, hasTab, http } = await open({
      own: [SP.studentsView],
      answers: { [`${BASE}/s1/suspensions`]: [{ id: 'x1', reason: 'Waiting', endedAt: 'x' }] },
    });
    expect(el.textContent).toContain('RA-1');
    expect(hasTab('students.tabs.history')).toBe(false);
    http.expectNone(HISTORY);
  });

  it('has the suspensions alone in the History tab when the API refuses the rest', async () => {
    const { el, openTab } = await open({
      own: [SP.auditView],
      answers: { [`${BASE}/s1/suspensions`]: [{ id: 'x1', reason: 'Waiting', endedAt: 'x' }] },
      failures: { [HISTORY]: 403 },
    });
    await openTab('students.tabs.history');
    expect(el.querySelector('app-suspensions')!.textContent).toContain('Waiting');
    expect(el.querySelector('app-audit-table, app-load-failed')).toBeNull();
  });

  it('says that the history could not be read, and tries again', async () => {
    const failures: Record<string, number> = { [HISTORY]: 503 };
    const { el, openTab, press, read } = await open({ own: [SP.auditView], failures });
    await openTab('students.tabs.history');
    const table = el.querySelector('app-audit-table')!;
    expect(table.textContent).toContain('common.loadFailed');
    delete failures[HISTORY];
    await press('common.retry', table);
    await read();
    expect(table.textContent).toContain('audit.empty');
  });

  it('looks for a brother or a sister in the branch of the student', async () => {
    const { el, openTab, http, settle } = await open({ own: [SP.relationsManage] });
    await openTab('students.tabs.relations');
    const number = el.querySelector<HTMLInputElement>('input[name=siblingNumber]')!;
    number.value = 'RA-2';
    number.dispatchEvent(new Event('input'));
    number.form!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    const search = http.expectOne((r) => r.url === BASE);
    expect(search.request.params.get('branchId')).toBe('jed');
    search.flush(pageOf({ id: 's2', studentNumber: 'RA-2' }));
    await settle();
    expect(http.expectOne(`${BASE}/s1/siblings`).request.body).toEqual({ studentId: 's2' });
  });

  it('reads the years to enrol in, in the branch of the student', async () => {
    const YEARS = '/api/v1/education/academic-years';
    const { openTab, press, read, branches } = await open({
      own: [SP.enrolmentsManage],
      answers: {
        [YEARS]: [{ id: 'y1', nameAr: 'y1', nameEn: 'y1', status: 'Active' }],
        [`${YEARS}/y1`]: { id: 'y1', terms: [] },
      },
    });
    await openTab('students.tabs.enrolment');
    await press('students.enrolment.actions.enrol');
    await read();
    expect(branches[YEARS]).toBe('jed');
    expect(branches[`${YEARS}/y1`]).toBe('jed');
  });

  it.each(['enrol', 'move'])(
    'looks for the grade and the program in the branch of the student: %s',
    async (action) => {
      const enrolment = {
        ...{ id: 'e1', status: 'Enrolled', academicYearId: 'y1', gradeId: 'g1', programId: 'p1' },
      };
      const { openTab, press, read, branches } = await open({
        own: [SP.enrolmentsManage],
        answers: {
          [`${BASE}/s1/enrolments`]: action === 'move' ? [enrolment] : [],
          '/api/v1/education/academic-years/y1': { id: 'y1', terms: [] },
        },
      });
      const lookups = ['grades', 'programs'].map((name) => `/api/v1/education/${name}/lookup`);
      await openTab('students.tabs.enrolment');
      await press(`students.enrolment.actions.${action}`);
      await read();
      // What can be chosen, and the names of what is chosen now.
      expect(lookups.map((url) => branches[url])).toEqual(['jed', 'jed']);
      for (const url of lookups) delete branches[url];
      for (const field of document.querySelectorAll<HTMLInputElement>(
        'app-definition-picker input',
      )) {
        field.value = 'a';
        field.dispatchEvent(new Event('input'));
      }
      // The pickers wait a moment before they search.
      await vi.waitFor(async () => {
        await read();
        expect(lookups.map((url) => branches[url])).toEqual(['jed', 'jed']);
      });
    },
  );
});
