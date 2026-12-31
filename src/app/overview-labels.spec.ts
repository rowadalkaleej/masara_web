import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { AuthService, BranchContextService, NavBadgesService } from '@core';
import * as CONFIGS from '@modules/catalog/configs/catalog-configs';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { CATALOG_DEFINITION_TYPES, REVIEWED_LISTS } from '@modules/catalog';
import { HP } from '@modules/home/data-access/permissions';
import { homeRoutes } from '@modules/home/home.routes';
import {
  BranchOverview,
  IEP_ENDS,
  OVERVIEW_KINDS,
  OVERVIEW_REPORTS,
  REASON_KINDS,
} from '@modules/iep/data-access/overview-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import { noDay } from '@modules/iep/testing/session-data';
import { words } from '@modules/iep/testing/words';
import { ConfirmService, DefinitionScreenConfig } from '@shared';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  translations: { ...arRoot, home: arHome, iep: arIep },
};
const english = {
  language: 'en' as const,
  translations: { ...enRoot, home: enHome, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|home|common|errors)\.\w|[{}]|undefined|null/;
const SUPERVISOR = 'branch_special_education_supervisor';
const HEAD = 'special_education_supervisor';

const OVERVIEW = '/api/v1/iep/overview';
const riyadh = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true };
const jeddah = { id: 'jed', code: 'JED', nameAr: 'جدة', nameEn: 'Jeddah', isActive: true };
const student = (id: string, nameEn: string) => ({
  ...{ id, studentNumber: `RA-${id}`, fullNameAr: 'ريم', fullNameEn: nameEn },
});

/** What waits in a branch, in numbers. */
const line = (branch: typeof riyadh, waiting: number, rest: object = {}) => ({
  ...{ branchId: branch.id, nameAr: branch.nameAr, nameEn: branch.nameEn, canDecide: true },
  ...{ students: 42, waitingForDecision: waiting, longestWaitDays: waiting ? 9 : null },
  overdueConversations: 2,
  ...rest,
});
const overview = (waiting: number, looks: number, rest: object = {}): BranchOverview => ({
  ...{ branchId: 'ruh', branchNameAr: 'الرياض', branchNameEn: 'Riyadh', canDecide: true },
  ...{ waitingForDecision: waiting, worthALook: looks, nothingWaits: 0, weekToApprove: null },
  ...{ kinds: [], decisions: [], looks: [] },
  ...rest,
});

/** Opens a page for someone with these roles by branch. The first branch is active. */
async function open(
  url: string,
  { language, translations }: Language,
  roles: Partial<Record<'ruh' | 'jed', string[]>>,
  permissions: string[] = [],
) {
  const has = (p: string) => permissions.includes(p);
  const active = signal('ruh');
  const switchBranch = vi.fn((id: string) => {
    active.set(id);
    return Promise.resolve(true);
  });
  TestBed.overrideProvider(AuthService, {
    useValue: {
      accessToken: () => null,
      isAuthenticated: () => true,
      user: () => ({ id: 'u1', fullName: 'منى', fullNameEn: 'Mona' }),
      portal: () => 'staff',
      permissions: () => new Set(permissions),
      hasPermission: (p: string | string[]) => [p].flat().every(has),
      hasPermissionAny: (p: string[]) => p.some(has),
      switchBranch,
    },
  });
  TestBed.overrideProvider(MatIconRegistry, { useValue: new FakeMatIconRegistry() });
  const branches = [riyadh, jeddah]
    .filter((b) => roles[b.id as 'ruh'])
    .map((b) => ({
      ...b,
      roles: roles[b.id as 'ruh']!.map((systemKey) => ({
        ...{ id: systemKey, nameAr: '', nameEn: '', systemKey },
      })),
    }));
  TestBed.overrideProvider(BranchContextService, {
    useValue: {
      branches: () => branches,
      activeBranchId: active,
      activeBranch: () => branches.find((b) => b.id === active()),
      holdsRole: (keys: string[]) =>
        branches.some((b) => b.roles.some((r) => keys.includes(r.systemKey))),
    },
  });
  const page = await openCatalog(
    url,
    [
      { path: 'home', children: homeRoutes },
      { path: 'iep', children: iepRoutes },
      { path: 'unavailable', children: [] },
    ],
    [],
    { language, translations },
  );
  const tick = async () => {
    for (let i = 0; i < 4; i++) await page.tick();
  };
  await tick();
  /** Answers every request that is waiting but that of the overview, by the end of its address, or with nothing. */
  const answer = async (answers: Record<string, unknown> = {}) => {
    for (const request of page.http.match((r) => r.url !== OVERVIEW)) {
      const { url } = request.request;
      const [, given] = Object.entries(answers).find(([end]) => url.endsWith(end)) ?? [];
      if (given === null) request.flush(null, { status: 503, statusText: 'Unavailable' });
      else if (given !== undefined) request.flush(given as object);
      else if (url.endsWith('/attention-list/mine'))
        request.flush({ waitsForDecision: [], worthALook: [] });
      else if (url.endsWith('/sessions/mine/today')) request.flush(noDay);
      else if (url.endsWith('/inbox/waiting')) request.flush({ count: 0 });
      else if (/\/(sessions\/mine|my-students|needing-action|nothing-waits)$|\/catalog\//.test(url))
        request.flush({ items: [], totalCount: 0 });
      else if (url.endsWith('/home')) request.flush(null as unknown as object);
      else request.flush([]);
    }
    await tick();
  };
  return { ...page, tick, answer, switchBranch };
}

type Page = Awaited<ReturnType<typeof open>>;
/** Its code and its texts load after the page. */
async function answerOverview(page: Page, value: BranchOverview, branchId = 'ruh') {
  (await page.requestTo(OVERVIEW, { branchId })).flush(value);
  await page.tick();
}
const atHome = () => TestBed.inject(NavBadgesService).counts().get('/home');
const isBefore = (a: Element, b: Element) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => localStorage.removeItem('masara.lang'));

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the home page of a Supervisor', () => {
  it.each([
    { ...arabic, n: 0, looks: 0, says: 'لا شيء ينتظر الآن' },
    { ...arabic, n: 0, looks: 1, says: 'لا طالب ينتظر قرارك، وطالب واحد يستحق الاطلاع' },
    { ...arabic, n: 1, looks: 2, says: 'طالب واحد ينتظر قرارك، وطالبان يستحقان الاطلاع' },
    { ...arabic, n: 2, looks: 3, says: 'طالبان ينتظران قرارك، و3 طلاب يستحقون الاطلاع' },
    { ...arabic, n: 3, looks: 11, says: '3 طلاب ينتظرون قرارك، و11 طالبًا يستحقون الاطلاع' },
    { ...arabic, n: 11, looks: 100, says: '11 طالبًا ينتظرون قرارك، و100 طالب يستحقون الاطلاع' },
    { ...arabic, n: 100, looks: 0, says: '100 طالب ينتظرون قرارك، ولا طالب يستحق الاطلاع' },
    { ...english, n: 7, looks: 5, says: '7 students wait for your decision, 5 are worth a look' },
    { ...english, n: 1, looks: 1, says: '1 student waits for your decision, 1 is worth a look' },
  ])('opens with the two numbers: $n and $looks ($language)', async (given) => {
    const page = await open('/home', given, { ruh: [SUPERVISOR] });
    await answerOverview(page, overview(given.n, given.looks));
    await page.answer();
    expect(words(page.el.querySelector('app-overview h2'))).toBe(given.says);
    expect(page.el.textContent).not.toMatch(RAW);
    // No tiles, and no work queue.
    expect(page.el.querySelector('app-kpi-tile, app-home-queue')).toBeNull();
  });

  it.each([
    { ...arabic, n: 1, says: 'محادثة واحدة تنتظر الرد', week: 'للأسبوع القادم' },
    { ...arabic, n: 2, says: 'محادثتان تنتظران الرد', week: 'للأسبوع القادم' },
    { ...arabic, n: 4, says: '4 محادثات تنتظر الرد', week: 'للأسبوع القادم' },
    { ...arabic, n: 12, says: '12 محادثة تنتظر الرد', week: 'للأسبوع القادم' },
    {
      ...{ ...english, n: 4, says: '4 conversations wait for an answer' },
      week: "Next week's Class Schedule is not approved",
    },
  ])('has the lines above the search and the rows: $n ($language)', async (given) => {
    const page = await open('/home', given, { ruh: [SUPERVISOR] });
    await answerOverview(page, overview(1, 0, { weekToApprove: '2026-04-12' }));
    await page.answer({ '/inbox/waiting': { count: given.n } });
    const conversations = page.el.querySelector('.conversations')!;
    expect(words(conversations)).toBe(given.says);
    expect(conversations.querySelector('a')!.getAttribute('href')).toBe(
      '/conversations/inbox?inBranch=ruh',
    );
    const week = page.el.querySelector('.week')!;
    expect(words(week)).toContain(given.week);
    const order = [conversations, week, page.el.querySelector('app-overview-search')!];
    order.push(page.el.querySelector('app-overview h2')!);
    for (let i = 1; i < order.length; i++) expect(isBefore(order[i - 1], order[i])).toBe(true);
  });

  it.each([
    { ...arabic, n: 0, says: 'جدة: لا طالب ينتظر قرارك' },
    { ...arabic, n: 3, says: 'جدة: 3 طلاب ينتظرون قرارك' },
    { ...english, n: 3, says: 'Jeddah: 3 students wait for your decision' },
  ])(
    'has a line for the other branch, and a tap works in that one: $n ($language)',
    async (given) => {
      const page = await open('/home', given, { ruh: [SUPERVISOR], jed: [SUPERVISOR] });
      await answerOverview(page, overview(1, 0));
      await page.answer({ '/overview/branches': [line(jeddah, given.n), line(riyadh, 1)] });
      const others = [...page.el.querySelectorAll<HTMLElement>('app-other-branches button')];
      expect(others.map((o) => words(o))).toEqual([given.says]);
      // The title says which one is shown.
      expect(words(page.el.querySelector('header'))).toContain(
        given.language === 'ar' ? 'الرياض ·' : 'Riyadh ·',
      );
      others[0].click();
      expect(page.switchBranch).toHaveBeenCalledWith('jed');
    },
  );

  it('shows the branch that they supervise when they work in another one', async () => {
    const page = await open('/home', english, { ruh: ['teacher'], jed: [SUPERVISOR] });
    await answerOverview(page, overview(1, 0, { branchId: 'jed' }), 'jed');
    page.http.expectOne((r) => r.url.endsWith('/branches/jed/inbox/waiting'));
  });

  it('has what a teacher has to do below the overview, and no reports to publish', async () => {
    const page = await open('/home', english, { ruh: [SUPERVISOR, 'teacher'] });
    await answerOverview(page, overview(1, 0));
    const teaching = {
      ...{ branchId: 'ruh', groupId: 'g1', groupNameAr: 'أ', groupNameEn: 'A', gradeId: 'g' },
      ...{ gradeSubjectId: 'm', subjectNameAr: 'علوم', subjectNameEn: 'Science', termId: 't' },
      ...{ termEndDate: '2999-01-20', students: 7, entered: 3 },
    };
    await page.answer({
      '/students/home': {
        branches: [],
        grades: [],
        myStudents: null,
        teaching: [teaching],
        yearResultsWaiting: [],
      },
    });
    const queue = page.el.querySelector('app-home-queue')!;
    expect(isBefore(page.el.querySelector('app-overview')!, queue)).toBe(true);
    expect([...queue.querySelectorAll('app-task-row .title')].map(words)).toEqual([
      'Enter marks · Science',
    ]);
    // The search of all students and the numbers beside the queue belong to the old page.
    expect(queue.querySelector('.search, .mini')).toBeNull();
    page.http.expectNone((r) => r.url.endsWith('/reports/to-publish'));
  });

  it('counts at Home in the menu those who wait in the branch that is shown', async () => {
    const page = await open('/home', english, { ruh: [SUPERVISOR], jed: [SUPERVISOR] });
    await page.answer({ '/overview/branches': [line(jeddah, 9), line(riyadh, 7)] });
    expect(atHome()).toBe(7);
  });

  it('stands when the rest cannot be read, which says so and can be tried again', async () => {
    const page = await open('/home', english, { ruh: [SUPERVISOR], jed: [SUPERVISOR] });
    await answerOverview(page, overview(3, 0));
    await page.answer({ '/overview/branches': null, '/inbox/waiting': null });
    expect(words(page.el.querySelector('app-overview h2'))).toContain('3 students');
    const failed = () => [...page.el.querySelectorAll('app-load-failed')];
    expect(failed().map(words)).toEqual([
      'Could not load how many conversations wait for an answer. Try again',
      'The numbers of the branches could not be loaded. Try again',
    ]);
    expect(atHome()).toBeUndefined();

    failed()[1].querySelector('button')!.click();
    await page.answer({ '/overview/branches': [line(jeddah, 2), line(riyadh, 3)] });
    expect(failed()).toEqual([]);
    expect(page.el.querySelectorAll('app-other-branches button')).toHaveLength(1);
    expect(atHome()).toBe(3);
  });

  it('has the rest when the overview cannot be read, which can be tried again', async () => {
    const page = await open('/home', english, { ruh: [SUPERVISOR] });
    (await page.requestTo(OVERVIEW)).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.answer({ '/inbox/waiting': { count: 2 } });
    expect(page.el.querySelector('.conversations')).not.toBeNull();
    page.el.querySelector<HTMLElement>('app-overview app-load-failed button')!.click();
    await answerOverview(page, overview(4, 0));
    expect(words(page.el.querySelector('app-overview h2'))).toContain('4 students');
  });

  it('counts at Home again when a mastery is confirmed on it, and drops an answer from before', async () => {
    const page = await open('/home', english, { ruh: [SUPERVISOR] });
    const reason = {
      ...{ kind: 'RuleMet' as const, waitingDays: 1, subjectId: 'o1', iepId: 'i1' },
      objective: { ar: 'ينظر', en: 'Looks up' },
    };
    const decisions = [{ student: student('s1', 'Reem'), reason }];
    await answerOverview(page, overview(1, 0, { decisions }));
    const numbers = () => page.http.match((r) => r.url.endsWith('/overview/branches'));
    const [before] = numbers();
    await page.answer();

    const button = page.el.querySelector<HTMLElement>('app-overview-reason button')!;
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    button.click();
    await page.tick();
    page.http.expectOne((r) => r.url.endsWith('/ieps/i1')).flush({ id: 'i1', version: 7 });
    await page.tick();
    page.http.expectOne((r) => r.url.endsWith('/master')).flush({ id: 'i1', version: 8 });
    await page.tick();
    expect(before.cancelled).toBe(true);
    await answerOverview(page, overview(0, 0, { nothingWaits: 1 }));
    await page.answer({ '/overview/branches': [line(riyadh, 1)] });
    // The number on the page is the one that was read last.
    expect(atHome()).toBeUndefined();
  });

  it('shows the other branch after a switch', async () => {
    const page = await open('/home', english, { ruh: [SUPERVISOR], jed: [SUPERVISOR] });
    await answerOverview(page, overview(1, 0));
    const both = [line(jeddah, 9), line(riyadh, 1)];
    await page.answer({ '/overview/branches': both });
    page.el.querySelector<HTMLElement>('app-other-branches button')!.click();
    await page.tick();
    await answerOverview(page, overview(9, 0, { branchId: 'jed', branchNameEn: 'Jeddah' }), 'jed');
    await page.answer({ '/overview/branches': both });
    expect(words(page.el.querySelector('header'))).toContain('Jeddah ·');
    expect(words(page.el.querySelector('app-overview h2'))).toContain('9 students');
    expect(words(page.el.querySelector('app-other-branches button'))).toContain('Riyadh');
    expect(atHome()).toBe(9);
  });
});

describe('the home page of the Head Supervisor', () => {
  it.each([
    {
      ...arabic,
      lines: [
        'الرياض: 7 طلاب ينتظرون قرار مشرف، الأقدم منذ 9 أيام',
        'جدة: لا طالب ينتظر قرار مشرف',
      ],
      catalog: ['هدفان تدريسيان ينتظران الانضمام إلى الدليل', '3 عناصر غير مراجَعة في الدليل'],
    },
    {
      ...english,
      lines: [
        'Riyadh: 7 students wait for a Supervisor, oldest waiting 9 days',
        'Jeddah: 0 students wait for a Supervisor',
      ],
      catalog: ['2 objectives wait to join the catalog', '3 catalog entries are not reviewed'],
    },
  ])(
    'has the branches as the API orders them, and the work in the catalog ($language)',
    async (given) => {
      const page = await open('/home', given, { ruh: [HEAD], jed: [HEAD] });
      const branches = [line(riyadh, 7), line(jeddah, 0)];
      await page.answer({
        ...{ '/overview/branches': branches, '/own-text': { items: [], totalCount: 2 } },
        '/catalog/goals': { items: [], totalCount: 3 },
      });
      // The page of the catalog is read once the branches are there.
      await page.answer({
        '/own-text': { items: [], totalCount: 2 },
        '/catalog/goals': { items: [], totalCount: 3 },
      });
      const links = [...page.el.querySelectorAll('.branches .line')];
      expect(links.map(words)).toEqual(given.lines);
      expect(links.map((l) => l.getAttribute('href'))).toEqual([
        '/iep/overview/ruh',
        '/iep/overview/jed',
      ]);
      const work = [...page.el.querySelectorAll('.catalog .line')];
      expect(work.map(words)).toEqual(given.catalog);
      expect(work.map((l) => l.getAttribute('href'))).toEqual(['/catalog/own-text', '/catalog']);
      expect(page.el.textContent).not.toMatch(RAW);
      expect(page.el.querySelector('app-overview, app-home-queue, app-kpi-tile')).toBeNull();
      expect(atHome()).toBeUndefined();
    },
  );

  it('says since today, and leaves out the catalog when nothing waits there', async () => {
    const page = await open('/home', english, { ruh: [HEAD] });
    await page.answer({ '/overview/branches': [line(riyadh, 1, { longestWaitDays: 0 })] });
    await page.answer();
    expect(words(page.el.querySelector('.branches .line'))).toContain('oldest waiting since today');
    expect(page.el.querySelector('.catalog')).toBeNull();
  });

  it('can be tried again when the branches cannot be read', async () => {
    const page = await open('/home', english, { ruh: [HEAD] });
    await page.answer({ '/overview/branches': null });
    const failed = page.el.querySelector('.branches app-load-failed')!;
    failed.querySelector('button')!.click();
    await page.answer({ '/overview/branches': [line(riyadh, 1)] });
    expect(page.el.querySelectorAll('.branches .line')).toHaveLength(1);
  });

  it('says that it could not count what is not reviewed, and tries again', async () => {
    const page = await open('/home', english, { ruh: [HEAD] });
    await page.answer({ '/overview/branches': [line(riyadh, 1)], '/catalog/goals': null });
    await page.answer({ '/catalog/goals': null });
    const catalog = page.el.querySelector('.catalog')!;
    expect(catalog.querySelector('.line')).toBeNull();
    expect(words(catalog)).toContain('Not everything that waits in the catalog could be loaded.');
    catalog.querySelector('button')!.click();
    await page.answer({ '/catalog/goals': { items: [], totalCount: 3 } });
    expect([...page.el.querySelectorAll('.catalog .line')].map(words)).toEqual([
      '3 catalog entries are not reviewed',
    ]);
  });

  it('has the conversations that wait in the branch that they supervise too, by its name', async () => {
    const page = await open('/home', english, { ruh: [HEAD], jed: [HEAD, SUPERVISOR] });
    page.http.expectOne((r) => r.url.endsWith('/branches/jed/inbox/waiting')).flush({ count: 2 });
    await page.answer({ '/overview/branches': [line(riyadh, 1), line(jeddah, 0)] });
    const conversations = page.el.querySelector('.conversations')!;
    expect(words(conversations)).toBe('2 conversations wait for an answer Jeddah');
    expect(conversations.querySelector('a')!.getAttribute('href')).toBe(
      '/conversations/inbox?inBranch=jed',
    );
    expect(page.el.querySelector('app-overview')).toBeNull();
  });

  it('counts the lists of the catalog that its own first page says are not reviewed', () => {
    const reviewed = (Object.values(CONFIGS) as DefinitionScreenConfig[])
      .filter((c) => c?.reviewsImportsOnly && c !== CONFIGS.RATING_MEANINGS)
      .map((c) => CATALOG_DEFINITION_TYPES.find((t) => t.type === c.type)!.api);
    expect(reviewed.sort()).toEqual([...REVIEWED_LISTS].sort());
  });
});

describe('the home page of whoever reads the overview', () => {
  const read = { canDecide: false };
  const dashboard = [HP.resultsApprove];

  it.each([
    {
      ...arabic,
      n: [1, 1, 1],
      says: 'طالب واحد في التربية الخاصة، واحد ينتظر قرار مشرف، محادثة واحدة متأخرة',
    },
    {
      ...arabic,
      n: [42, 7, 2],
      says: '42 طالبًا في التربية الخاصة، 7 ينتظرون قرار مشرف، محادثتان متأخرتان',
    },
    {
      ...arabic,
      n: [3, 0, 0],
      says: '3 طلاب في التربية الخاصة، لا أحد ينتظر قرار مشرف، لا محادثات متأخرة',
    },
    {
      ...{ ...english, n: [42, 7, 2] },
      says: '42 special education students, 7 waiting for a Supervisor, 2 overdue conversations',
    },
  ])(
    'has one sentence for the branch, which opens it: $n ($language)',
    async ({ n, says, ...given }) => {
      for (const role of ['branch_manager', 'academic_coordinator']) {
        const page = await open('/home', given as Language, { ruh: [role] }, dashboard);
        const [students, waiting, overdueConversations] = n;
        await page.answer({
          '/overview/branches': [
            line(riyadh, waiting, { ...read, students, overdueConversations }),
          ],
        });
        const sentence = page.el.querySelector('.special-education')!;
        expect(words(sentence)).toBe(says);
        expect(sentence.querySelector('a')!.getAttribute('href')).toBe('/iep/overview/ruh');
        expect(page.el.querySelector('app-overview')).toBeNull();
        TestBed.resetTestingModule();
      }
    },
  );

  it('has none without such students', async () => {
    const page = await open('/home', english, { ruh: ['branch_manager'] }, dashboard);
    await page.answer({ '/overview/branches': [line(riyadh, 0, { ...read, students: 0 })] });
    expect(page.el.querySelector('.special-education')).toBeNull();
  });

  it('is the page of the Supervisor, with the numbers of the Branch Manager below, for who is both', async () => {
    const page = await open('/home', english, { ruh: ['branch_manager', SUPERVISOR] }, dashboard);
    await answerOverview(page, overview(1, 0));
    await page.answer({ '/overview/branches': [line(riyadh, 1)] });
    const numbers = page.el.querySelector('app-home-dashboard')!;
    expect(isBefore(page.el.querySelector('app-overview')!, numbers)).toBe(true);
    // The overview is on the page already.
    expect(page.el.querySelector('.special-education')).toBeNull();
  });

  it('says when the numbers cannot be read', async () => {
    const page = await open('/home', english, { ruh: ['branch_manager'] }, dashboard);
    await page.answer({ '/overview/branches': null });
    expect(words(page.el.querySelector('app-load-failed'))).toContain('numbers of the branches');
  });

  it('keeps the sentence of their branch for a Branch Manager who is the Head Supervisor too', async () => {
    const page = await open(
      '/home',
      english,
      { ruh: ['branch_manager', HEAD], jed: [HEAD] },
      dashboard,
    );
    await page.answer({ '/overview/branches': [line(riyadh, 7), line(jeddah, 1)] });
    expect(page.el.querySelectorAll('.branches .line')).toHaveLength(2);
    const sentences = [...page.el.querySelectorAll('.special-education')].map(words);
    expect(sentences).toHaveLength(1);
    expect(sentences[0]).toContain('42 special education students');
  });

  describe('in the table of branches', () => {
    const inTable = (b: typeof riyadh) => ({
      ...{ branchId: b.id, active: 10, applicants: 0 },
      ...{ sheetsToApprove: 0, yearResultsToApprove: 0 },
    });
    const answers = (lines: object[]) => ({
      '/students/home': {
        ...{ branches: [riyadh, jeddah].map(inTable), grades: [] },
        ...{ myStudents: null, teaching: [], yearResultsWaiting: [] },
      },
      '/organization/overview': {
        ...{ branchCount: 2, activeBranchCount: 2, userCount: 4, supervision: null },
        branches: [riyadh, jeddah].map((b) => ({ ...b, managerName: 'سارة', userCount: 2 })),
      },
      '/overview/branches': lines,
    });
    const both = (role: string) => ({ ruh: [role], jed: [role] });
    const seesAll = [...dashboard, HP.branchesView];

    it.each([
      { ...arabic, headers: ['التربية الخاصة', 'بانتظار قرار مشرف', 'محادثات متأخرة'] },
      {
        ...english,
        headers: ['Special education', 'For a Supervisor', 'Overdue conversations'],
      },
    ])(
      'has three columns for the Organization Administrator ($language)',
      async ({ headers, ...given }) => {
        const page = await open('/home', given as Language, both('company_admin'), seesAll);
        await page.answer(answers([line(riyadh, 7, read)]));
        expect([...page.el.querySelectorAll('th')].map(words).slice(-3)).toEqual(headers);
        const row = (code: string) =>
          [...page.el.querySelectorAll('tbody tr')].find((r) => words(r).includes(code))!;
        expect([...row('RUH').querySelectorAll('td')].map(words).slice(-3)).toEqual([
          '42',
          '7',
          '2',
        ]);
        expect([...row('RUH').querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
          '/organization/branches/ruh',
          '/iep/overview/ruh',
        ]);
        // A branch without an overview, such as a deactivated one.
        expect([...row('JED').querySelectorAll('td')].map(words).slice(-3)).toEqual([
          '—',
          '—',
          '—',
        ]);
        expect(row('JED').querySelectorAll('a')).toHaveLength(1);
        expect(page.el.querySelector('.special-education')).toBeNull();
      },
    );

    it('has them too for an Organization Administrator who is the Head Supervisor', async () => {
      const roles = ['company_admin', HEAD];
      const page = await open('/home', english, { ruh: roles, jed: roles }, seesAll);
      await page.answer(answers([line(riyadh, 7), line(jeddah, 0)]));
      expect(words(page.el.querySelector('thead'))).toContain('Special education');
      expect(page.el.querySelector('tbody a[href="/iep/overview/ruh"]')).not.toBeNull();
      expect(page.el.querySelectorAll('.branches .line')).toHaveLength(2);
      expect(page.el.querySelector('.special-education')).toBeNull();
    });

    it('has none of them for the Platform Administrator, who does not ask either', async () => {
      const page = await open('/home', english, both('platform_admin'), seesAll);
      page.http.expectNone((r) => r.url.includes('/iep/overview'));
      await page.answer(answers([]));
      expect(words(page.el.querySelector('thead'))).not.toContain('Special education');
      expect(page.el.innerHTML).not.toContain('/iep/overview');
    });
  });
});

describe('the overview of a branch, with the real translations', () => {
  it.each([arabic, english])('has every text of the rows ($language)', async (given) => {
    const page = await open('/iep/overview/ruh', given, { ruh: [HEAD] });
    const objective = { ar: 'ينظر', en: 'Looks up' };
    const rows = REASON_KINDS.map((kind, waitingDays) => ({
      student: student(kind, kind),
      reason: { kind, waitingDays, subjectId: 'x1', iepId: 'i1', objective },
    }));
    const kinds = OVERVIEW_KINDS.map((kind) => ({ kind, students: 1 }));
    await answerOverview(
      page,
      overview(12, 7, { decisions: rows, looks: rows.slice(0, 1), kinds }),
    );
    expect(page.el.querySelectorAll('app-overview-row')).toHaveLength(REASON_KINDS.length + 1);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    [arabic, 0, 'منذ اليوم'],
    [arabic, 1, 'ينتظر منذ يوم واحد'],
    [arabic, 2, 'ينتظر منذ يومين'],
    [arabic, 5, 'ينتظر منذ 5 أيام'],
    [arabic, 11, 'ينتظر منذ 11 يومًا'],
    [arabic, 100, 'ينتظر منذ 100 يوم'],
    [english, 1, 'Waiting 1 day'],
    [english, 5, 'Waiting 5 days'],
  ] as const)('says for how long: %#', async (given, waitingDays, says) => {
    const page = await open('/iep/overview/ruh', given, { ruh: [HEAD] });
    const reason = { kind: 'Referral', waitingDays, subjectId: 'x1', iepId: null, objective: null };
    await answerOverview(
      page,
      overview(1, 0, { decisions: [{ student: student('s1', 'Reem'), reason }] }),
    );
    expect(words(page.el.querySelector('app-overview-reason .muted'))).toBe(says);
  });

  it.each([arabic, english])(
    'has every text of an opened row and of the rest ($language)',
    async (given) => {
      for (const [i, status] of OVERVIEW_REPORTS.entries()) {
        const endedHow = IEP_ENDS[i];
        const page = await open('/iep/overview/ruh', given, { ruh: ['branch_manager'] });
        await answerOverview(page, overview(0, 0, { canDecide: false, nothingWaits: 3 }));
        const reem = student('s1', 'Reem');
        page.http
          .expectOne((r) => r.url.endsWith('/nothing-waits'))
          .flush({ items: [reem], page: 1, pageSize: 20, totalCount: 3 });
        await page.tick();
        page.el
          .querySelector<HTMLElement>('app-overview-nothing-waits app-overview-row button')!
          .click();
        await page.tick();
        page.http.expectOne(`${OVERVIEW}/students/s1`).flush({
          ...{ student: reem, branchId: 'ruh', canDecide: false, decisions: [], looks: [] },
          iep: {
            ...{ id: 'i1', status: 'Completed', sessionsHeld: 12, sessions: 40, openFlags: 2 },
            progress: { percent: 62.5, mastered: 3, of: 5 },
            ...{ endedHow, endedOn: '2026-03-14' },
          },
          report: { status, publishedOn: '2026-03-15' },
        });
        await page.tick();
        expect(words(page.el)).toContain(given.language === 'ar' ? '3 من 5' : '3 of 5');
        expect(page.el.textContent).not.toMatch(RAW);
        TestBed.resetTestingModule();
      }
    },
  );
});
