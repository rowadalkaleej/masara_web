import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  LanguageService,
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { educationRoutes } from '@modules/education/education.routes';
import { identityRoutes } from '@modules/identity/identity.routes';
import { organizationRoutes } from '@modules/organization/organization.routes';
import { studentsRoutes } from '@modules/students/students.routes';
import { of } from 'rxjs';
import root from '../../public/i18n/ar.json';
import education from '../../public/i18n/education/ar.json';
import identity from '../../public/i18n/identity/ar.json';
import organization from '../../public/i18n/organization/ar.json';
import students from '../../public/i18n/students/ar.json';

const id = (n: number) => `01a2c38a-2db8-7823-a8f7-0000000000${String(n).padStart(2, '0')}`;
const [
  SELF,
  BRANCH,
  YEAR,
  GRADE,
  GONE,
  USER,
  ROLE,
  NATION,
  DOMAIN,
  STAGE,
  HIDDEN,
  GROUP,
  SUBJECT,
  PROGRAM,
  LINK,
  FAMILY,
  LEVEL,
  OTHER_BRANCH,
] = Array.from({ length: 18 }, (_, n) => id(n + 1));
const named = (nameAr: string, extra = {}) => ({ nameAr, nameEn: 'English', ...extra });
/** What a reader must not meet: an id, a time stamp, a list as code, a key without a text, the code of a permission. */
const RAW =
  /[0-9a-f]{8}-[0-9a-f]{4}|\d{4}-\d\d-\d\dT|\[|\{|audit\.|definitions\.|identity\.users|[A-Z][a-z]+(Id|At|By|Key)\b/;

const row = (entityName: string, action: string, from: object | null, to: object | null) => ({
  id: `${entityName}-${action}`,
  timestamp: '2026-12-29T20:50:00Z',
  action,
  entityName,
  entityId: SELF,
  module: 'any',
  userId: USER,
  userEmail: 'ahmed@example.test',
  oldValues: from,
  newValues: to,
  changedColumns: from && to ? Object.keys(to) : [],
});
/** For an address that cannot answer. */
const UNAVAILABLE = 503;
/** What the system adds to every record. */
const FILLED_IN = { Id: SELF, CreatedAt: '2026-12-29T20:50:00.349063+00:00', CreatedBy: USER };

describe('a history, in words', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  /** Opens the page over an API that answers by address, and gives the lines of its history. */
  async function open(url: string, rows: object[], answers: Record<string, unknown>) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: { ...root, education, identity, organization, students } },
          translocoConfig: { availableLangs: ['ar'], defaultLang: 'ar' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'education', children: educationRoutes },
            { path: 'identity', children: identityRoutes },
            { path: 'organization', children: organizationRoutes },
            { path: 'students', children: studentsRoutes },
          ] satisfies Routes,
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '' } },
        {
          provide: DEFINITION_TYPES,
          multi: true,
          useValue: [...CATALOG_DEFINITION_TYPES, ...EDUCATION_DEFINITION_TYPES],
        },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            isGuardian: () => false,
            hasBothPortals: () => false,
            portal: () => 'staff',
            user: () => ({ id: USER, mustChangePassword: false }),
            permissions: () => new Set(['audit.view']),
            permissionsBranchId: () => BRANCH,
            permissionsIn: () => of(new Set(['audit.view'])),
            hasPermission: () => true,
            hasPermissionAny: () => true,
          },
        },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: USER,
      branches: [{ id: BRANCH, code: 'DMM', isActive: true, roles: [], ...named('الدمام') }],
      activeBranchId: BRANCH,
    });
    await TestBed.inject(LanguageService).use('ar');
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const el = harness.fixture.nativeElement as HTMLElement;
    const history = { items: rows, page: 1, pageSize: 10, totalCount: rows.length };
    /** Answers what is asked, and says whether anything was. */
    const settle = async () => {
      let answered = false;
      for (let i = 0; i < 8; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        harness.detectChanges();
        for (const request of http.match(() => true)) {
          answered = true;
          const path = request.request.url.replace('/v1', '');
          if (path === '/audit' || path.endsWith('/history')) request.flush(history);
          else if (answers[path] === UNAVAILABLE)
            request.flush(null, { status: 503, statusText: 'Service Unavailable' });
          else if (path in answers) request.flush(answers[path] as object);
          else request.flush(null, { status: 404, statusText: 'Not Found' });
        }
      }
      harness.detectChanges();
      return answered;
    };
    const opened = TestBed.inject(Router).navigateByUrl(url);
    await settle();
    await opened;
    await settle();
    const tab = [...el.querySelectorAll<HTMLElement>('[role=tab]')].find((t) =>
      ['السجل', 'النشاط'].includes(t.textContent!.trim()),
    );
    tab?.click();
    for (let i = 0; i < 10 && !el.querySelector('app-audit-table .changes li'); i++) await settle();
    const table = el.querySelector('app-audit-table')!;
    // The names come after the rows, in their own requests: wait until nothing is asked and nothing changes any more.
    for (let quiet = 0, last = '', i = 0; quiet < 2 && i < 40; i++) {
      const answered = await settle();
      quiet = !answered && table.textContent === last ? quiet + 1 : 0;
      last = table.textContent!;
    }
    expect(table.textContent).not.toMatch(RAW);
    return [...table.querySelectorAll('.changes li')].map((li) =>
      [...li.querySelectorAll('strong, .muted > app-sentence')]
        .map((part) => part.textContent!.trim())
        .join(' | '),
    );
  }

  it('of a group', async () => {
    const lines = await open(
      `/education/groups/${SELF}`,
      [
        row('Group', 'Create', null, {
          ...FILLED_IN,
          Code: 'G1',
          Status: 0,
          Domains: '[]',
          BranchId: BRANCH,
          Capacity: 10,
          AcademicYearId: YEAR,
          StageId: null,
        }),
        row(
          'Group',
          'Update',
          { Status: 0, GradeId: null, StageId: GONE, Domains: '[]' },
          { Status: 1, GradeId: GRADE, StageId: null, Domains: `["${DOMAIN}"]` },
        ),
      ],
      {
        [`/education/branches/${BRANCH}/groups/${SELF}`]: {
          ...named('فصل'),
          id: SELF,
          code: 'G1',
          status: 'Active',
          academicYearId: YEAR,
          domainIds: [],
          warnings: [],
          capacity: 10,
        },
        '/education/academic-years': [named('عام 1448', { id: YEAR })],
        '/education/grades/lookup': [named('الصف الأول', { id: GRADE })],
        '/education/stages/lookup': [],
        '/catalog/domains/lookup': [named('التواصل', { id: DOMAIN })],
      },
    );
    expect(lines).toEqual([
      'الرمز | — | G1',
      'الحالة | — | مخطط',
      'الفرع | — | الدمام',
      'السعة | — | 10',
      'العام الدراسي | — | عام 1448',
      'الحالة | مخطط | نشط',
      'الصف | — | الصف الأول',
      'المرحلة | لم يعد موجودًا | —',
      'المجالات | — | التواصل',
    ]);
  });

  it('of an academic year', async () => {
    const lines = await open(
      `/education/academic-years/${SELF}`,
      [row('AcademicYear', 'Create', null, { ...FILLED_IN, StartDate: '2026-08-23', Status: 1 })],
      {
        [`/education/academic-years/${SELF}`]: {
          ...named('عام'),
          id: SELF,
          status: 'Active',
          terms: [],
        },
      },
    );
    expect(lines).toEqual(['تاريخ البداية | — | 23/08/2026', 'الحالة | — | نشط']);
  });

  it('of a grade and of the whole Education module', async () => {
    const lines = await open(
      '/education/history',
      [
        row('Grade', 'Create', null, { ...FILLED_IN, Status: 0, StageId: STAGE, ResultLayout: 2 }),
        row('Program', 'Update', { Links: '{}' }, { Links: `{"stages":["${STAGE}"]}` }),
        row('TeachingAssignment', 'Create', null, { ...FILLED_IN, UserId: USER, Kind: 2, Role: 1 }),
        row('BranchCalendarSettings', 'Create', null, { BranchId: BRANCH, SchoolDays: [0, 1] }),
        row(
          'TeachingAssignment',
          'Update',
          { UserId: GONE, GroupId: HIDDEN, GradeSubjectId: GONE },
          { UserId: HIDDEN, GroupId: GROUP, GradeSubjectId: LINK },
        ),
      ],
      {
        '/education/stages/lookup': [named('الابتدائية', { id: STAGE, type: 'education.stage' })],
        '/education/grades/lookup': [],
        '/education/programs/lookup': [],
        '/education/subjects/lookup': [],
        '/education/groups/names': [named('فصل النجوم', { id: GROUP })],
        // It has the subject for one program only.
        '/education/grade-subjects': [
          { id: LINK, gradeId: GRADE, subjectId: SUBJECT, programId: PROGRAM },
        ],
        '/education/definitions/lookup': [
          named('الصف الأول', { id: GRADE }),
          named('الرياضيات', { id: SUBJECT }),
          named('برنامج الدمج', { id: PROGRAM }),
        ],
        '/identity/users/names': {
          names: [{ id: USER, fullName: 'هند سالم', fullNameEn: null }],
          gone: [GONE],
        },
      },
    );
    expect(lines).toEqual([
      'الحالة | — | نشط',
      'المرحلة | — | الابتدائية',
      'نموذج النتيجة | — | الدرجات الموزونة',
      'المراحل | — | الابتدائية',
      'المستخدم | — | هند سالم',
      'النوع | — | رائد الفصل',
      'الدور | — | المعلم الأساسي',
      'الفرع | — | الدمام',
      'أيام الدراسة | — | الأحد والاثنين',
      'المستخدم | لم يعد موجودًا | الاسم غير متاح',
      'المجموعة | الاسم غير متاح | فصل النجوم',
      'مادة الصف | لم يعد موجودًا | الرياضيات · الصف الأول · برنامج الدمج',
    ]);
  });

  it('of a student', async () => {
    const lines = await open(
      `/students/${SELF}`,
      [
        row('Student', 'Create', null, {
          ...FILLED_IN,
          Version: 0,
          Gender: 1,
          IdType: 1,
          IdNumber: '***',
          Status: 1,
          FullNameAr: 'سعد أحمد',
          'NameAr.First': 'سعد',
          DateOfBirth: '2016-03-10',
          HasAttended: false,
          NationalityId: NATION,
          BranchId: OTHER_BRANCH,
          PhotoKey: 'photos/1',
          'Passport.Number': '***',
        }),
        row('Student', 'Update', { IdNumber: '***' }, { IdNumber: '***' }),
        row('Student', 'Update', { FamilyId: null }, { FamilyId: FAMILY }),
        row('Student', 'Update', { FamilyId: HIDDEN }, { FamilyId: null }),
        // The student came from a branch that this reader does not see. The API answers 404 for it.
        row('Student', 'Update', { BranchId: OTHER_BRANCH }, { BranchId: BRANCH }),
      ],
      {
        [`/students/${SELF}`]: {
          id: SELF,
          studentNumber: 'RA-1',
          branchId: BRANCH,
          fullNameAr: 'سعد',
          fullNameEn: null,
          nameAr: { first: 'سعد' },
          nameEn: null,
          status: 'Active',
          idType: 'NationalId',
          idNumber: '1012345678',
          dateOfBirth: '2016-03-10',
          address: {},
          passport: {},
          social: {},
          noor: {},
          previousSchools: [],
        },
        // Inactive, so the list to choose from does not have it.
        '/students/lists/nationalities': [],
        '/students/lists/names': [named('سعودي', { id: NATION })],
        '/students/families/names': [
          { id: FAMILY, nameAr: 'العتيبي', nameEn: null, familyCardNumber: '4455' },
        ],
      },
    );
    expect(lines).toEqual([
      'الجنس | — | ذكر',
      'نوع الهوية | — | هوية وطنية',
      'الحالة | — | متقدم',
      'الاسم الأول (عربي) | — | سعد',
      'تاريخ الميلاد | — | 10/03/2016',
      'الجنسية | — | سعودي',
      'الفرع | — | الاسم غير متاح',
      'رقم الهوية | تغيّر (لا تُعرض القيمة)',
      'الأسرة | — | العتيبي · 4455',
      'الأسرة | الاسم غير متاح | —',
      'الفرع | الاسم غير متاح | الدمام',
    ]);
  });

  it('raises no message when only names could not be read', async () => {
    const shownOnTheFile = {
      id: SELF,
      branchId: BRANCH,
      status: 'Active',
      idType: 'NationalId',
      dateOfBirth: '2016-03-10',
      previousSchools: [],
      studentNumber: 'RA-1',
      fullNameAr: 'سعد',
      nationalityId: NATION,
      ...{ address: {}, passport: {}, social: {}, noor: {}, nameAr: { first: 'سعد' } },
    };
    const student = await open(
      `/students/${SELF}`,
      [row('Student', 'Create', null, { NationalityId: NATION, FamilyId: FAMILY })],
      {
        [`/students/${SELF}`]: shownOnTheFile,
        '/students/lists/nationalities': [],
        '/students/lists/names': UNAVAILABLE,
        '/students/families/names': UNAVAILABLE,
      },
    );
    expect(student).toEqual(['الجنسية | — | الاسم غير متاح', 'الأسرة | — | الاسم غير متاح']);
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);

    TestBed.resetTestingModule();
    const user = await open(
      `/identity/users/${SELF}`,
      [row('ApplicationUser', 'Create', null, { NationalityId: NATION })],
      {
        [`/identity/users/${SELF}`]: { id: SELF, fullName: 'سارة', isActive: true, profile: {} },
        '/students/lists/nationalities': [],
        '/students/lists/education-levels': [],
        '/students/lists/names': UNAVAILABLE,
      },
    );
    expect(user).toEqual(['الجنسية | — | الاسم غير متاح']);
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);

    TestBed.resetTestingModule();
    const education = await open(
      '/education/history',
      [
        row('TeachingAssignment', 'Create', null, {
          UserId: USER,
          GroupId: GROUP,
          GradeSubjectId: LINK,
          SpecializationId: DOMAIN,
        }),
      ],
      {
        '/education/groups/names': UNAVAILABLE,
        '/education/grade-subjects': [
          { id: LINK, gradeId: GRADE, subjectId: SUBJECT, programId: null },
        ],
        '/education/definitions/lookup': UNAVAILABLE,
        '/catalog/specializations/lookup': UNAVAILABLE,
        '/identity/users/names': UNAVAILABLE,
      },
    );
    expect(education).toHaveLength(4);
    for (const line of education) expect(line).toMatch(/ \| — \| الاسم غير متاح$/);
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });

  it('of a user', async () => {
    const lines = await open(
      `/identity/users/${SELF}`,
      [
        row(
          'ApplicationUser',
          'Update',
          { IsActive: true, NationalityId: null, EducationLevelId: GONE },
          { IsActive: false, NationalityId: NATION, EducationLevelId: LEVEL },
        ),
        row('UserRoleAssignment', 'Create', null, {
          Id: id(40),
          UserId: SELF,
          RoleId: ROLE,
          ScopeType: 1,
          ScopeId: BRANCH,
          AssignedAt: '2026-12-29T20:50:00+00:00',
          AssignedBy: USER,
        }),
      ],
      {
        [`/identity/users/${SELF}`]: {
          id: SELF,
          fullName: 'سارة',
          email: 'sara@example.test',
          isActive: true,
          preferredLanguage: 'ar',
          profile: {},
        },
        [`/identity/roles/${ROLE}`]: named('معلم', { id: ROLE }),
        '/students/lists/nationalities': [],
        '/students/lists/education-levels': [],
        '/students/lists/names': [named('سعودي', { id: NATION }), named('ثانوي', { id: LEVEL })],
      },
    );
    expect(lines).toEqual([
      'نشط | نعم | لا',
      'الجنسية | — | سعودي',
      'المستوى التعليمي | لم يعد موجودًا | ثانوي',
      'الدور | — | معلم',
      'المستوى | — | الفرع',
      'الفرع | — | الدمام',
    ]);
  });

  it('of a role, whose permissions have their names only', async () => {
    const lines = await open(
      `/identity/roles/${SELF}`,
      [
        row('RolePermission', 'Create', null, {
          RoleId: SELF,
          PermissionCode: 'identity.users.view',
        }),
        row('RolePermission', 'Delete', { RoleId: SELF, PermissionCode: 'old.code' }, null),
      ],
      {
        [`/identity/roles/${SELF}`]: {
          ...named('مدير'),
          id: SELF,
          level: 'branch',
          isActive: true,
          permissions: [],
          userCount: 0,
        },
        '/identity/permissions': {
          modules: [
            {
              module: 'identity',
              labelKey: 'permissions.modules.identity',
              groups: [
                {
                  group: 'users',
                  labelKey: 'permissions.groups.identity.users',
                  permissions: [
                    {
                      code: 'identity.users.view',
                      minimumLevel: 'branch',
                      labelKey: 'permissions.identity.users.view',
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    );
    expect(lines).toEqual(['الصلاحية | — | عرض المستخدمين', 'الصلاحية | لم يعد موجودًا | —']);
  });

  it('of a branch', async () => {
    const lines = await open(
      `/organization/branches/${SELF}`,
      [
        row(
          'Branch',
          'Update',
          { ManagerUserId: HIDDEN, DeactivatedAt: null, LogoKey: null },
          { ManagerUserId: USER, DeactivatedAt: '2026-12-29T20:50:00+00:00', LogoKey: 'logo/1' },
        ),
      ],
      {
        [`/organization/branches/${SELF}`]: {
          ...named('جدة'),
          id: SELF,
          code: 'JED',
          city: 'جدة',
          isActive: true,
          manager: null,
          logoVersion: null,
          version: 1,
        },
        '/identity/users/names': {
          names: [{ id: USER, fullName: 'هند سالم', fullNameEn: 'Hind Salem' }],
          gone: [],
        },
      },
    );
    expect(lines).toEqual(['المدير | الاسم غير متاح | هند سالم']);
  });
});
