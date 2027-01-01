import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog/catalog.types';
import { detailsOf } from '@modules/catalog/testing/open-catalog';
import { configurationRoutes } from '@modules/configuration/configuration.routes';
import { homeRoutes } from '@modules/home/home.routes';
import { identityRoutes } from '@modules/identity/identity.routes';
import { organizationRoutes } from '@modules/organization/organization.routes';
import { studentsRoutes } from '@modules/students/students.routes';

const AR = 'سارة';
const EN = 'Sara';
/** Beside nothing but this name. */
const branch = {
  ...{ id: 'b1', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', city: 'RUH', isActive: true },
  ...{ managerUserId: 'u1', managerName: AR, managerNameEn: EN, userCount: 2, version: 1 },
};
const manager = {
  ...{ userId: 'u1', fullName: AR, fullNameEn: EN, email: 'u1@example.test', isActive: true },
  hasManagerRole: false,
};
const at = '2026-12-20T08:00:00Z';
const student = {
  ...{ id: 's1', studentNumber: 'RA-1', branchId: 'b1', status: 'Suspended', version: 1 },
  ...{ fullNameAr: 'سالم', fullNameEn: null, nameAr: {}, nameEn: null, address: {} },
  ...{ passport: {}, social: {}, noor: {}, previousSchools: [], dateOfBirth: '2016-03-10' },
};
const telling = { telling: 'No', at };
const list = (...items: object[]) => ({
  ...{ items, page: 1, pageSize: 20 },
  totalCount: items.length,
});
const overview = {
  ...{ branchCount: 1, activeBranchCount: 1, userCount: 2, supervision: null },
  branches: [branch, { ...branch, id: 'b2', managerName: null, managerNameEn: null }],
};
const asks = { questions: [], requiredAttachments: [] };
const formVersion = (number: number) => ({
  ...{ number, publishedAt: at, publishedByName: AR, publishedByNameEn: EN },
  ...{ reachesActiveIeps: true, appliedAt: null, appliedByName: null, appliedByNameEn: null },
  ...asks,
});

/** The sentences with a name in them. Every other text is its key. */
const SENTENCES = {
  organization: { manager: { noRole: '{{name}}' } },
  definitions: { review: { reviewedBy: '{{name}}' } },
};

const NONE_TO_APPROVE = { sheetsToApprove: 0, yearResultsToApprove: 0 };

/** What the API answers. Everything else is not there. */
const ANSWERS: Record<string, unknown> = {
  '/organization/overview': overview,
  '/organization/branches': list(branch),
  '/organization/branches/b1': { ...branch, manager },
  '/organization/branches/b1/users': list({ ...manager, id: 'u1', roles: [] }),
  '/configuration/history': list({
    ...{ id: 'c1', key: 'k', category: 'general', level: 'global', changeType: 'overrideSet' },
    ...{ changedBy: 'u1', changedByName: AR, changedByNameEn: EN, changedAt: at, masked: true },
  }),
  '/identity/security-events': list({
    ...{ id: 'e1', type: 'roleAssigned', occurredAt: at, details: null },
    ...{ actorUserId: 'u1', actorName: AR, actorNameEn: EN },
    ...{ targetUserId: 'u1', targetName: AR, targetNameEn: EN },
  }),
  '/identity/users/u1': {
    ...{ id: 'u1', fullName: AR, email: 'u1@example.test', isActive: true, version: 1 },
    ...{ createdAt: at, profile: { fullNameEn: EN } },
  },
  '/catalog/checklists/c1': {
    ...detailsOf('c1', 'checklist', { reviewedAt: at }),
    ...{ reviewedByName: AR, reviewedByNameEn: EN },
    ...{ currentVersion: 1, currentVersionIsUsed: false, sections: [] },
  },
  '/catalog/checklists/c1/versions': [
    {
      ...{ number: 1, isCurrent: true, isUsed: false, itemCount: 0, createdAt: at },
      ...{ createdBy: 'u1', createdByName: AR, createdByNameEn: EN },
    },
  ],
  '/catalog/session-forms/f1': detailsOf('f1', 'session_form', { attributes: asks }),
  '/catalog/session-forms/f1/versions': {
    ...{ hasUnpublishedChanges: false, activeIeps: 0 },
    versions: [formVersion(2), formVersion(1)],
  },
  '/catalog/skills/k1': detailsOf('k1', 'skill'),
  '/catalog/skills/k1/revisions': [
    {
      ...{ revision: 1, content: {}, changeNote: null, createdAt: at },
      ...{ createdBy: 'u1', createdByName: AR, createdByNameEn: EN },
    },
  ],
  '/students/s1': student,
  '/students/s1/suspensions': [
    {
      ...{ id: 'x1', reason: '-', suspendedAt: at, suspendedByName: AR, suspendedByNameEn: EN },
      ...{ endedAt: null, endedByName: null, endedByNameEn: null },
    },
    {
      ...{ id: 'x2', reason: '-', suspendedAt: at, suspendedByName: null, suspendedByNameEn: null },
      ...{ endedAt: at, endedByName: AR, endedByNameEn: EN },
    },
  ],
  '/students/erasure-requests': list({
    ...{
      id: 'r1',
      studentId: 's1',
      studentNameAr: 'سالم',
      studentNameEn: null,
      askedBy: 'Student',
    },
    ...{ recordedAt: at, recordedByName: AR, recordedByNameEn: EN, dueOn: '2027-01-19' },
    ...{ daysLeft: null, extension: null },
    decision: { ...telling, decision: 'Refused', byName: AR, byNameEn: EN },
  }),
  '/students/erasure-holds': [
    {
      ...{ id: 'h1', studentId: 's1', studentNameAr: 'سالم', studentNameEn: null },
      ...{ studentStatus: 'Active', reason: 'Complaint', note: null, placedAt: at },
      ...{ placedByName: AR, placedByNameEn: EN },
    },
  ],
  '/education/home': { branches: [] },
  '/students/home': {
    branches: ['b1', 'b2'].map((branchId) => ({ branchId, active: 2, ...NONE_TO_APPROVE })),
    ...{ grades: [], yearResultsWaiting: [], enrolment: null },
  },
};

describe('the name of a member of staff is shown in the language of the app', () => {
  async function answerAll(): Promise<void> {
    const http = TestBed.inject(HttpTestingController);
    // Some lists wait a moment before they ask.
    for (let quiet = 0; quiet < 5; quiet++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 100));
      TestBed.inject(ApplicationRef).tick();
      for (const r of http.match((q) => !q.url.endsWith('.json'))) {
        const answer = ANSWERS[r.request.url.replace('/api/v1', '')];
        if (r.cancelled) continue;
        if (answer) r.flush(answer as object);
        else r.flush([]);
        quiet = 0;
      }
    }
  }

  async function open(url: string) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: SENTENCES, en: SENTENCES },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'organization', children: organizationRoutes },
            { path: 'configuration', children: configurationRoutes },
            { path: 'identity', children: identityRoutes },
            { path: 'catalog', children: catalogRoutes },
            { path: 'students', children: studentsRoutes },
            { path: 'home', children: homeRoutes },
          ],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => false,
            user: () => ({ id: 'u9', fullName: '-', email: '-' }),
            portal: () => 'staff',
            permissions: () => ({ has: () => true }),
            permissionsBranchId: () => null,
            hasPermission: () => true,
            hasPermissionAny: () => true,
          },
        },
        {
          provide: BranchContextService,
          useValue: {
            branches: () => ['b1', 'b2'].map((id) => ({ ...branch, id, roles: [] })),
            activeBranchId: () => 'b1',
            activeBranch: () => ({ ...branch, roles: [] }),
            holdsRole: () => false,
          },
        },
      ],
    });
    void TestBed.inject(LanguageService).use('en');
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl(url);
    await answerAll();
    return harness.fixture.nativeElement as HTMLElement;
  }

  const clickOn = async (root: ParentNode, selector: string, text: string) => {
    const found = [...root.querySelectorAll<HTMLElement>(selector)].find((e) =>
      e.textContent.includes(text),
    );
    if (!found) throw new Error(`No "${text}"`);
    found.click();
    await answerAll();
  };

  afterEach(() => {
    localStorage.removeItem('masara.lang');
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  /** The place, how to get there, where the name stands, and how often. */
  const places: [string, string, ((el: HTMLElement) => Promise<void>) | null, string, number][] = [
    ['the manager in the overview', '/organization', null, 'td', 1],
    ['the manager in the list of branches', '/organization/branches', null, 'td', 1],
    [
      'the manager on the page of a branch, and in the note about their role',
      '/organization/branches/b1',
      null,
      'dd.manager, .alert-warning',
      2,
    ],
    [
      'the people of a branch',
      '/organization/branches/b1',
      (el) => clickOn(el, '[role=tab]', 'organization.details.users'),
      'app-branch-users td',
      1,
    ],
    ['the manager on the home page', '/home', null, 'td', 1],
    ['who changed a setting', '/configuration/history', null, 'td', 1],
    ['who did something and to whom', '/identity/security-activity', null, 'td', 2],
    [
      'the same in the details of the event',
      '/identity/security-activity',
      (el) => clickOn(el, 'td button', 'identity.events.types.roleAssigned'),
      'app-security-event-details dd',
      2,
    ],
    ['the title of the page of a user', '/identity/users/u1', null, 'h1', 1],
    [
      'who made a version of a checklist',
      '/catalog/checklists/c1',
      (el) => clickOn(el, '[role=tab]', 'catalog.checklists.versions'),
      'app-checklist-tab td',
      1,
    ],
    ['who reviewed an entry', '/catalog/checklists/c1', null, 'app-tag', 1],
    [
      'who made a revision of an entry',
      '/catalog/skills/k1',
      (el) => clickOn(el, '[role=tab]', 'definitions.tabs.revisions'),
      'mat-panel-description',
      1,
    ],
    [
      'who published a version of a session form',
      '/catalog/session-forms/f1',
      (el) => clickOn(el, '[role=tab]', 'catalog.sessionForms.content'),
      'mat-panel-description',
      1,
    ],
    ['who suspended a student', '/students/s1', null, 'app-suspensions', 1],
    [
      'who recorded and who decided about an erasure',
      '/students/erasure',
      null,
      'td.mat-column-recorded, td.mat-column-decision',
      2,
    ],
    ['who placed a hold', '/students/erasure?tab=holds', null, 'td.mat-column-since', 1],
  ];

  it.each(places)('%s', async (_, url, go, where, times) => {
    const el = await open(url);
    await go?.(el);
    for (const [language, shown, other] of [
      ['en', EN, AR],
      ['ar', AR, EN],
    ] as const) {
      void TestBed.inject(LanguageService).use(language);
      await answerAll();
      const text = [...document.querySelectorAll(where)].map((e) => e.textContent).join('\n');
      expect(text.split(shown).length - 1, text).toBe(times);
      expect(text).not.toContain(other);
    }
  });
});
