import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { AuthService, BranchContextService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { educationRoutes } from '@modules/education/education.routes';
import { homeRoutes } from '@modules/home/home.routes';
import { TaskRow } from '@modules/home/ui/task-row';
import arRoot from '../../public/i18n/ar.json';
import arEducation from '../../public/i18n/education/ar.json';
import enEducation from '../../public/i18n/education/en.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, education: arEducation, home: arHome },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, education: enEducation, home: enHome },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(home|education|common|definitions|profile)\.\w|[{}]|undefined|null/;

const riyadh = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true };
const jeddah = { id: 'jed', code: 'JED', nameAr: 'جدة', nameEn: 'Jeddah', isActive: true };
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

/** Opens a page and answers every request with what is given for it, or with nothing. */
async function open(
  url: string,
  { language, translations }: Language,
  portal: 'staff' | 'guardian',
  answers: Record<string, unknown>,
  branches = [riyadh],
) {
  TestBed.overrideProvider(AuthService, {
    useValue: {
      accessToken: () => null,
      isAuthenticated: () => false,
      user: () => ({ fullName: 'نورة', fullNameEn: 'Noura' }),
      portal: () => portal,
      permissions: () => new Set(),
      permissionsBranchId: () => branches[0]?.id ?? null,
      hasPermission: () => true,
      hasPermissionAny: () => true,
    },
  });
  TestBed.overrideProvider(MatIconRegistry, { useValue: new FakeMatIconRegistry() });
  TestBed.overrideProvider(BranchContextService, {
    useValue: {
      branches: () => branches.map((b) => ({ ...b, roles: [] })),
      activeBranchId: () => 'ruh',
      activeBranch: () => ({ ...riyadh, roles: [] }),
      holdsRole: () => false,
    },
  });
  const page = await openCatalog(
    url,
    [
      { path: 'home', children: homeRoutes },
      { path: 'education', children: educationRoutes },
    ],
    [],
    { language, translations },
  );
  for (let i = 0; i < 3; i++) await page.tick();
  for (const request of page.http.match(() => true)) {
    const path = request.request.url.replace('/api/v1', '');
    request.flush((answers[path] ?? (path.endsWith('/home') ? null : [])) as object);
  }
  await page.tick();
  return page.el;
}

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the home pages, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  describe('year results to approve', () => {
    const waiting = (year: string, groupId: string, count: number) => ({
      ...{ academicYearId: `y${year}`, yearNameAr: `عام ${year}`, yearNameEn: `Year ${year}` },
      ...{ branchId: 'ruh', groupId, groupNameAr: 'فصل', groupNameEn: 'Class', count },
    });

    it.each([
      {
        ...arabic,
        titles: ['اعتماد النتائج السنوية · الرياض', 'اعتماد النتائج السنوية · الرياض'],
        details: ['عام 2026 · عدد النتائج: 5', 'عام 2025 · عدد النتائج: 1'],
      },
      {
        ...english,
        titles: ['Approve year results · Riyadh', 'Approve year results · Riyadh'],
        details: ['Year 2026 · Results: 5', 'Year 2025 · Results: 1'],
      },
    ])(
      'have a line for each year, which opens it in that branch ($language)',
      async ({ titles, details, ...given }) => {
        const el = await open('/home', given, 'staff', {
          '/students/home': {
            branches: [
              {
                ...{ branchId: 'ruh', active: 9, applicants: 0 },
                ...{ sheetsToApprove: 0, yearResultsToApprove: 6 },
              },
            ],
            ...{ grades: [], myStudents: null, teaching: [] },
            yearResultsWaiting: [
              waiting('2026', 'g1', 2),
              waiting('2026', 'g2', 3),
              waiting('2025', 'g3', 1),
            ],
          },
        });
        const rows = [...el.querySelectorAll('app-task-row')];
        expect(rows.map((r) => words(r.querySelector('.title')!))).toEqual(titles);
        expect(rows.map((r) => words(r.querySelector('.detail')!))).toEqual(details);
        const links = rows.map((r) => r.querySelector('a')!);
        expect(links.map((a) => a.getAttribute('href'))).toEqual([
          '/students/results?inBranch=ruh&year=y2026&group=g1',
          '/students/results?inBranch=ruh&year=y2025&group=g3',
        ]);
        expect(el.textContent).not.toMatch(RAW);
      },
    );
  });

  describe('what an administrator must fix', () => {
    const overview = (supervision: object | null) => ({
      ...{ branchCount: 2, activeBranchCount: 2, userCount: 4 },
      branches: [riyadh, jeddah].map((b) => ({ ...b, managerName: 'سارة', userCount: 2 })),
      supervision,
    });

    it.each([
      {
        ...arabic,
        texts: ['لم يُعيَّن مشرف عام للتربية الخاصة', 'فرع بلا مشرف تربية خاصة · جدة'],
      },
      {
        ...english,
        texts: ['No Head Supervisor appointed', 'Branch without a Supervisor · Jeddah'],
      },
    ])('names the problem and opens the users ($language)', async ({ texts, ...given }) => {
      const el = await open('/home', given, 'staff', {
        '/organization/overview': overview({
          hasHeadSupervisor: false,
          branchIdsWithoutSupervisor: ['jed'],
          branchIdsWithWaitingAppointment: [],
        }),
      });
      const rows = [...el.querySelectorAll('app-task-row')];
      expect(rows.map((r) => words(r.querySelector('.title')!))).toEqual(texts);
      expect(rows.map((r) => r.querySelector('a')!.getAttribute('href'))).toEqual([
        '/identity/users',
        '/identity/users?inBranch=jed',
      ]);
      expect(el.textContent).not.toMatch(RAW);
      expect(document.documentElement.dir).toBe(given.dir);
    });

    it.each([
      {
        ...arabic,
        details: ['JED', 'RUH · تعيين بانتظار موافقة مدير الفرع'],
        buttons: ['تعيين مشرف', 'عرض المستخدمين'],
      },
      {
        ...english,
        details: ['JED', 'RUH · Appointment waits for the Branch Manager'],
        buttons: ['Appoint', 'Open the users'],
      },
    ])(
      'says where an appointment waits already ($language)',
      async ({ details, buttons, ...given }) => {
        const el = await open('/home', given, 'staff', {
          '/organization/overview': overview({
            hasHeadSupervisor: true,
            branchIdsWithoutSupervisor: ['ruh', 'jed'],
            branchIdsWithWaitingAppointment: ['ruh'],
          }),
        });
        expect([...el.querySelectorAll('app-task-row .detail')].map(words).sort()).toEqual(details);
        expect(el.textContent).not.toMatch(RAW);

        // Its button has words in the list of tasks, which who is Head Supervisor too gets.
        const list = [undefined, 'home.actions.openUsers'].map(async (actionKey) => {
          const row = TestBed.createComponent(TaskRow);
          row.componentRef.setInput('task', {
            ...{ kind: 'branchWithoutSupervisor', actionKey, due: null, count: 1, tone: 'red' },
            ...{ about: { ar: '', en: '' }, detail: { ar: '', en: '' }, link: ['/identity/users'] },
          });
          await row.whenStable();
          return words(row.nativeElement.querySelector('a'));
        });
        expect(await Promise.all(list)).toEqual(buttons);
      },
    );

    it.each([
      { ...arabic, waiting: ['jed'], count: 'لديك مهمة واحدة' },
      { ...arabic, waiting: ['jed', 'ruh'], count: 'لديك مهمتان' },
      { ...english, waiting: ['jed'], count: 'You have 1 task' },
      { ...english, waiting: ['jed', 'ruh'], count: 'You have 2 tasks' },
    ])('counts what waits as one says it ($language, $count)', async (given) => {
      const el = await open('/home', given, 'staff', {
        '/organization/overview': overview({
          hasHeadSupervisor: true,
          branchIdsWithoutSupervisor: given.waiting,
          branchIdsWithWaitingAppointment: [],
        }),
      });
      const subtitle = words(el.querySelector('app-page-header')!);
      expect(subtitle.endsWith(`· ${given.count}`), subtitle).toBe(true);
    });

    it('says nothing of it to who is not told', async () => {
      const el = await open('/home', english, 'staff', {
        '/organization/overview': overview(null),
      });
      expect(el.querySelectorAll('app-task-row')).toHaveLength(0);
    });
  });

  describe('who has no specialization', () => {
    const home = (...withoutSpecialization: { branchId: string; count: number }[]) => ({
      '/education/home': { academicYearId: null, branches: [], withoutSpecialization },
    });

    it.each([
      { ...arabic, n: 1, says: 'معلم أو أخصائي واحد بلا تخصص مسجل' },
      { ...arabic, n: 2, says: 'معلمان أو أخصائيان بلا تخصص مسجل' },
      { ...arabic, n: 3, says: '3 من المعلمين والأخصائيين بلا تخصص مسجل' },
      { ...arabic, n: 11, says: '11 من المعلمين والأخصائيين بلا تخصص مسجل' },
      { ...arabic, n: 100, says: '100 من المعلمين والأخصائيين بلا تخصص مسجل' },
      { ...english, n: 1, says: '1 teacher or specialist has no specialization set' },
      { ...english, n: 3, says: '3 teachers and specialists have no specialization set' },
    ])(
      'are counted, and the line opens their list: $n ($language)',
      async ({ n, says, ...given }) => {
        const el = await open('/home', given, 'staff', home({ branchId: 'ruh', count: n }));
        const line = el.querySelector('.without-specialization')!;
        expect(words(line)).toBe(says);
        expect(line.querySelector('a')!.getAttribute('href')).toBe(
          '/education/staff-without-specialization?inBranch=ruh',
        );
      },
    );

    it('have a line for each branch, with its name, for who works in several', async () => {
      const counts = home({ branchId: 'ruh', count: 2 }, { branchId: 'jed', count: 1 });
      const el = await open('/home', english, 'staff', counts, [riyadh, jeddah]);
      expect([...el.querySelectorAll('.without-specialization')].map(words)).toEqual([
        '2 teachers and specialists have no specialization setRiyadh',
        '1 teacher or specialist has no specialization setJeddah',
      ]);
    });

    it('have no line when everybody has one', async () => {
      const el = await open('/home', english, 'staff', home());
      expect(el.querySelector('.without-specialization')).toBeNull();
    });

    it.each([
      { ...arabic, texts: ['بلا تخصص مسجل', 'الدور', 'معلم', 'أخصائي', 'الرقم الوظيفي'] },
      {
        ...english,
        texts: ['No specialization set', 'Role', 'Teacher', 'Specialist', 'Employee code'],
      },
    ])('have every text on the list ($language)', async ({ texts, ...given }) => {
      const person = { fullName: 'عمر', fullNameEn: 'Omar', employeeCode: null };
      const el = await open('/education/staff-without-specialization', given, 'staff', {
        '/education/branches/ruh/staff-without-specialization': [
          { ...person, userId: 'u1', isSpecialist: false },
          { ...person, userId: 'u2', isSpecialist: true },
        ],
      });
      for (const text of texts) expect(words(el)).toContain(text);
      expect(el.textContent).not.toMatch(RAW);
    });
  });

  describe('the card of a child', () => {
    const child = {
      ...{ studentId: 's1', fullNameAr: 'هدى', fullNameEn: 'Huda', studentNumber: 'RA-1' },
      ...{
        branchNameAr: 'الرياض',
        branchNameEn: 'Riyadh',
        gradeNameAr: 'أول',
        gradeNameEn: 'First',
      },
      ...{ groupNameAr: null, groupNameEn: null },
    };
    const conversations = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...{ conversationId: `c${i}`, studentId: 's1', hasNewMessage: true },
      }));

    it.each([
      {
        ...arabic,
        lines: [
          'جديد لكم محادثة فيها رسالة جديدة · هدى',
          'مطلوب منكم 5 أشياء: أسئلة وأنشطة · هدى',
          'هذا الأسبوع الثلاثاء، 7 أبريل · علاج النطق · هدى',
        ],
      },
      {
        ...english,
        lines: [
          'New for you A conversation with a new message · Huda',
          'Asked of you 5 things: questions and activities · Huda',
          'This week Tuesday 7 April · Speech therapy · Huda',
        ],
      },
    ])('has its three lines ($language)', async ({ lines, ...given }) => {
      const el = await open('/home', given, 'guardian', {
        '/students/my-children': [child],
        '/conversations/mine/unopened': conversations(1),
        '/iep/my-children/next-sessions': [
          {
            ...{ studentId: 's1', day: '2026-04-07' },
            service: { ar: 'علاج النطق', en: 'Speech therapy' },
          },
        ],
        '/diagnosis/my-children/parent-items-to-answer': [{ studentId: 's1', itemCount: 3 }],
        '/conversations/activity-requests/to-do': [
          { conversationId: 'c9', studentId: 's1', title: 'هذا الأسبوع', count: 2 },
        ],
      });
      expect([...el.querySelectorAll('.child .line')].map(words)).toEqual(lines);
      expect(el.textContent).not.toMatch(RAW);
    });

    const reports = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...{ reportId: `r${i}`, studentId: 's1', kind: 'OnDemand', isUpdated: false },
        ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
      }));

    it.each([
      [arabic, 2, 0, 'محادثتان فيهما رسائل جديدة'],
      [arabic, 3, 0, '3 محادثات فيها رسائل جديدة'],
      [arabic, 11, 0, '11 محادثة فيها رسائل جديدة'],
      [arabic, 100, 0, '100 محادثة فيها رسائل جديدة'],
      [english, 2, 0, '2 conversations with new messages'],
      [arabic, 0, 2, 'تقريرا تقدم'],
      [arabic, 0, 3, '3 تقارير تقدم'],
      [arabic, 0, 11, '11 تقرير تقدم'],
      [english, 0, 2, '2 progress reports'],
      [arabic, 1, 1, 'شيئان جديدان: رسائل وتقارير'],
      [arabic, 1, 2, '3 أشياء جديدة: رسائل وتقارير'],
      [arabic, 1, 10, '11 شيئًا جديدًا: رسائل وتقارير'],
      [english, 1, 1, '2 new things: messages and reports'],
    ] as const)('has one line for several new things: %#', async (given, n, ofReports, says) => {
      const el = await open('/home', given, 'guardian', {
        '/students/my-children': [child],
        '/conversations/mine/unopened': conversations(n),
        '/iep/my-children/reports/unopened': reports(ofReports),
      });
      expect(el.querySelectorAll('.child .new a')).toHaveLength(1);
      const link = el.querySelector('.child .new a')!;
      expect(words(link)).toContain(says);
      expect(link.getAttribute('href')).toBe(n ? '/conversations' : '/my-children/s1');
      expect(el.textContent).not.toMatch(RAW);
    });
  });
});
