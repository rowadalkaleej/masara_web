import { APIRequestContext, Locator, Page } from '@playwright/test';
import ar from '../public/i18n/notifications/ar.json';
import en from '../public/i18n/notifications/en.json';
import { faults, faultsOf } from './design-faults';
import { GUARDIAN_PASSWORD, guardianOf, signInAsGuardian } from './diagnosis/guardian-support';
import { discipline, startDiagnosis } from './diagnosis/sections-support';
import {
  RANGES,
  TEMPLATES,
  activate,
  approveEligible,
  deactivate,
  draftOf,
  make,
  startedDraft,
  templateSettings,
} from './iep/iep-support';
import {
  AHMED,
  ApiAs,
  HESSA,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  chooseMore,
  expect,
  expectNoViolations,
  newSession,
  openMore,
  openYear,
  run,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from './support';

/**
 * The design rules that only a browser can see, on the main pages: in Arabic at the width of a desktop and of a phone, and in English
 * at that of a desktop. `faults` names each fault with its place on the page.
 */
const PAGES = [
  '/home',
  '/organization',
  '/organization/branches',
  '/identity/users',
  '/identity/users/new',
  '/identity/roles',
  '/identity/security-activity',
  '/configuration',
  '/configuration/settings/branch',
  '/configuration/history',
  '/education/academic-years',
  '/education/groups',
  '/education/teachers',
  '/education/assignments',
  '/education/grade-subjects',
  '/students',
  '/students/new',
  '/students/parents',
  '/students/scores',
  '/students/results',
  '/catalog',
  '/catalog/skill-items',
  '/catalog/branch-services',
  '/notifications/templates',
  '/notifications/deliveries',
  '/me',
  '/me/sessions',
];

/** A new student in Riyadh, and the page of a conversation that the father started. */
async function askedByAFather(
  request: APIRequestContext,
  names: { about: string; father: string; offset: number },
): Promise<{ studentId: string; conversation: string }> {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, names.about);
  const father = await guardianOf(request, ahmed, studentId, names.father, names.offset);
  const asFather = await ApiAs.signIn(request, father.email, GUARDIAN_PASSWORD);
  const { id } = await asFather.post<{ id: string }>('/api/v1/conversations/questions', {
    ...{ studentId, title: `Design ${run}`, message: `What does he need? ${run}` },
  });
  return { studentId, conversation: `/conversations/${id}` };
}

/** Pages of the daily work of a Supervisor: lists, a student's file, diagnosis and IEPs, and a conversation that the father started. */
async function pagesOfASupervisor(request: APIRequestContext): Promise<string[]> {
  const { studentId, conversation } = await askedByAFather(request, {
    ...{ about: 'DesignPages', father: 'design-pages-father', offset: 152 },
  });
  return [
    ...['/diagnosis/referrals/to-decide', '/iep/class-schedule', '/conversations/inbox'],
    ...[`/students/${studentId}`, `/diagnosis/students/${studentId}`],
    ...[`/iep/students/${studentId}`, conversation],
  ];
}

/** The pages of a new group in Riyadh, which has not started, and of a new teacher there. */
async function pagesOfGroupAndTeacher(ahmed: ApiAs): Promise<string[]> {
  const education = '/api/v1/education';
  const branch = `${education}/branches/${await ahmed.branchId('RUH')}`;
  const { id: academicYearId } = await openYear(ahmed);
  const stage = await make(ahmed, `${education}/stages`, 'DSGS', {});
  const grade = await make(ahmed, `${education}/grades`, 'DSGG', { parentId: stage.id });
  const subject = await make(ahmed, `${education}/subjects`, 'DSGM', {});
  const group = await make(ahmed, `${branch}/groups`, 'DSGR', {
    ...{ academicYearId, gradeId: grade.id, capacity: 20 },
  });
  const teacher = await ahmed.post<{ userId: string }>(`${branch}/teachers`, {
    person: {
      ...{ fullName: `معلم ${run}`, email: uniqueEmail('design-teacher'), preferredLanguage: 'ar' },
    },
    specialization: {
      ...{ subjectIds: [subject.id], primarySubjectId: subject.id, gradeIds: [grade.id] },
      specializationIds: [],
    },
    ...{ otherBranchIds: [], sendInvitation: false },
  });
  return [`/education/groups/${group.id}`, `/education/teachers/${teacher.userId}`];
}

/** A progress report as the API gives it to a Supervisor, who may do all that its status allows. */
function reportFor(status: string) {
  const isDraft = status === 'Draft';
  const at = '2026-06-16T08:00:00Z';
  const by = { id: 'u1', fullName: 'سارة خالد', fullNameEn: 'Sara Khaled' };
  return {
    ...{ id: status, iepId: 'i1', status, version: 7, kind: 'OnDemand', term: null },
    student: { id: 's1', studentNumber: 'RA-240118', fullNameAr: 'ليان أحمد', fullNameEn: 'Layan' },
    content: {
      ...{ firstDay: '2026-03-15', lastDay: '2026-06-15', message: 'فصل جيد', skills: [] },
      student: { fullNameAr: 'ليان أحمد', fullNameEn: 'Layan', gender: 'Female' },
    },
    ...{ objectives: [], fingerprint: isDraft ? 'f1' : null, isShownToGuardians: true },
    ...{ created: { by, at }, published: isDraft ? null : { by, at } },
    ...{ discarded: null, withdrawn: null, iepReopenedOn: null, iepReopeningReason: null },
    ...{ newFinalReportComes: false, dataChanged: false, versionNumber: 1, followsId: null },
    versions: [
      {
        ...{ id: status, versionNumber: 1, status, iepReopenedOn: null },
        publishedAt: isDraft ? null : at,
      },
    ],
    ...{ openings: [], discussionId: null, reportRequestId: null },
    ...{ canEdit: isDraft, canWithdraw: !isDraft, canDecide: true },
    ...{ allowsNewVersion: !isDraft, canMakeNewVersion: !isDraft },
    decisions: { mastery: [], sessionChanges: [], fileRemovals: [], iepVersion: 31 },
    information: { flags: [], sessions: [] },
  };
}

/** A page with every button that it can have: those that stay in its title bar on a phone, and those in its menu "More" there. */
interface WithAllButtons {
  path: string;
  stays: string[];
  inMenu?: string[];
  /** On a desktop, those beside "More", where there is no room for all either. */
  besideMoreOnDesktop?: string[];
}

/**
 * No fault in both languages, on a desktop, where all have room unless the page says which, and then on a phone, also with the menu open: the longer words of one
 * can need a second row alone. The names are in English.
 */
async function keepsTheRules(page: Page, pages: readonly WithAllButtons[]): Promise<void> {
  const buttons = page.locator('app-page-header [actions] :is(a, button)');
  for (const language of ['ar', 'en']) {
    await page.evaluate((lang) => localStorage.setItem('masara.lang', lang), language);
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const { path, stays, inMenu = [], besideMoreOnDesktop } of pages) {
      expect(await faultsOf(page, [path]), `${language} at 1440 px`).toEqual([]);
      if (besideMoreOnDesktop) {
        await expect(buttons).toHaveCount(besideMoreOnDesktop.length + 1);
        if (language === 'en') await expect(buttons).toHaveText([...besideMoreOnDesktop, 'More']);
      } else {
        await expect(buttons).toHaveCount(stays.length + inMenu.length);
      }
    }
    await page.setViewportSize({ width: 390, height: 900 });
    for (const { path, stays, inMenu } of pages) {
      expect(await faultsOf(page, [path]), language).toEqual([]);
      if (language === 'en') {
        await expect(buttons).toHaveText(inMenu ? [...stays, 'More'] : stays);
      }
      if (!inMenu) continue;
      await buttons.last().click();
      const items = page.getByRole('menuitem');
      await expect(items).toHaveCount(inMenu.length);
      if (language === 'en') await expect(items).toHaveText(inMenu);
      expect(await faults(page), `the menu of ${path} in ${language}`).toEqual([]);
    }
  }
}

for (const { language, width } of [
  { language: 'ar', width: 1440 },
  { language: 'ar', width: 390 },
  { language: 'en', width: 1440 },
] as const) {
  test.describe(`in the language ${language}`, () => {
    test.use({ language });

    test(`the main pages keep the design rules at ${width} px`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, AHMED);
      expect(await faultsOf(page, PAGES)).toEqual([]);
    });
  });
}

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  test('the page of an academic year keeps the design rules', async ({ page, request }) => {
    const { id } = await openYear(await ApiAs.signIn(request, AHMED));
    await signIn(page, AHMED);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await faultsOf(page, [`/education/academic-years/${id}`]), `at ${width} px`).toEqual(
        [],
      );
      await expect(page.getByRole('table').first()).toBeVisible();
    }
  });

  test('the pages of a Supervisor and of a student keep the design rules', async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    const paths = await pagesOfASupervisor(request);
    await signIn(page, HESSA);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await faultsOf(page, paths), `at ${width} px`).toEqual([]);
    }
  });

  test('the pages of a guardian keep the design rules', async ({ page, request }) => {
    test.setTimeout(90_000);
    const ahmed = await ApiAs.signIn(request, AHMED);
    const studentId = await applicant(ahmed, 'DesignChild');
    await signInAsGuardian(page, await guardianOf(request, ahmed, studentId, 'design-father', 294));
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [path, text] of [
        ['/home', `DesignChild ${run}`],
        ['/my-children', `DesignChild ${run}`],
        [`/my-children/${studentId}`, 'رقم الهوية'],
        ['/my-children/contact', 'البريد والهواتف والعنوان'],
        ['/conversations', 'محادثاتي'],
      ]) {
        expect(await faultsOf(page, [path]), `at ${width} px`).toEqual([]);
        await expect(page.getByRole('main').getByText(text).first()).toBeVisible();
      }
    }
  });

  test('a form of the catalog keeps the design rules', async ({ page, request }) => {
    await asHeadSupervisor(page, request, 'design-catalog');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await faultsOf(page, ['/catalog/skill-items/new']), `at ${width} px`).toEqual([]);
    }
  });

  test('the English name stands in the order of the Arabic one, below it', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/students/new');
    const x = async (id: string) => Math.round((await page.locator(id).boundingBox())!.x);
    await expect(page.locator('#nameEn-first')).toBeVisible();
    for (const part of ['first', 'father', 'grandfather', 'family']) {
      expect(Math.abs((await x(`#nameEn-${part}`)) - (await x(`#nameAr-${part}`)))).toBeLessThan(2);
    }
  });

  test('on a phone, a row of a list is a card with its labels', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await signIn(page, AHMED);
    await page.goto('/organization/branches');
    const row = page.getByRole('row').filter({ hasText: 'RUH' });
    const cells = row.getByRole('cell');
    await expect(cells.first()).toContainText('RUH');
    const box = async (cell: number) => (await cells.nth(cell).boundingBox())!;
    for (const cell of [0, 1, 2, 3, 4]) {
      expect((await box(cell)).y + (await box(cell)).height).toBeLessThanOrEqual(
        (await box(cell + 1)).y + 1,
      );
    }
    // The label is drawn by the style sheet: the heading of the column says it to a screen reader.
    const label = await cells.nth(2).evaluate((cell) => getComputedStyle(cell, '::before').content);
    expect(label).toContain('المدينة');
    await expect(page.getByRole('columnheader', { name: 'المدينة' })).toBeAttached();
    await row.getByRole('button', { name: 'إجراءات' }).click();
    await expect(page.getByRole('menuitem')).toBeVisible();
  });

  test('a list can be sorted on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await signIn(page, AHMED);
    await page.goto('/organization/branches');
    await expect(page.getByRole('row').filter({ hasText: 'RUH' })).toBeVisible();
    const sorted = page.waitForRequest((request) => request.url().includes('sort=city'));
    await page.getByRole('columnheader', { name: 'المدينة' }).click();
    await sorted;
  });

  /** The board of a group of three students with long names that begin alike, on a phone. */
  async function groupOfLongNames(page: Page): Promise<Locator> {
    const student = (id: string, fullNameAr: string) => ({
      student: { id, studentNumber: id, fullNameAr, fullNameEn: null },
      ...{ session: { id: `x-${id}`, canRecord: true }, runningSince: null },
      isLeftOpenTooLong: false,
    });
    await page.route('**/api/**/sessions/groups/g1', (route) =>
      route.fulfill({
        json: {
          ...{ id: 'g1', room: null },
          sessions: [
            student('s1', 'عبدالرحمن خالد محمد العبداللطيف المبارك'),
            student('s2', 'عبدالرحمن خالد بن عبدالعزيز بن محمد العبداللطيف'),
            student('s3', 'عبدالرحمن سعد بن عبدالعزيز بن محمد العبداللطيف'),
          ],
        },
      }),
    );
    await page.setViewportSize({ width: 390, height: 900 });
    await signIn(page, MOHAMED);
    await page.goto('/iep/groups/g1');
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    return tabs;
  }

  test('the tabs of a group show who each student is, also with a long name', async ({ page }) => {
    const tabs = await groupOfLongNames(page);
    // The names are measured in the font of the school: a wider one that stands in for a moment needs more room.
    await page.evaluate(async () => {
      await document.fonts.ready;
      if (!document.fonts.check('14px "DIN Next LT Arabic"'))
        throw new Error('The font is missing.');
    });
    for (const tab of await tabs.all()) {
      const { height, isCut } = await tab.evaluate((el: HTMLElement) => ({
        height: el.offsetHeight,
        isCut: [...el.children].some(
          (part) =>
            !part.matches('.cdk-visually-hidden') &&
            (part.scrollWidth > part.clientWidth + 1 || part.scrollHeight > part.clientHeight + 4),
        ),
      }));
      expect(height).toBe(52);
      expect(isCut).toBe(false);
    }
    await expect(tabs.first()).toHaveAccessibleName(
      /^عبدالرحمن المبارك \(عبدالرحمن خالد محمد العبداللطيف المبارك\)/,
    );
    expect(await faults(page)).toEqual([]);
  });

  test('a tab of a group keeps its height while the font of the school is not there', async ({
    page,
  }) => {
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'font' ? route.abort() : route.fallback(),
    );
    const tabs = await groupOfLongNames(page);
    for (const tab of await tabs.all()) {
      expect(await tab.evaluate((el: HTMLElement) => el.offsetHeight)).toBe(52);
    }
    // Every name is still there for who cannot see it.
    await expect(tabs.nth(1)).toHaveAccessibleName(
      /^عبدالرحمن خالد بن عبدالعزيز بن محمد العبداللطيف/,
    );
  });

  test('the count stands beside the bell', async ({ page }) => {
    await page.route('**/v1/notifications/me?*', (route) =>
      route.fulfill({ json: { unreadCount: 120, page: { items: [] } } }),
    );
    await signIn(page, AHMED);
    const bell = page.locator('app-notification-bell');
    const count = (await bell.locator('.badge').boundingBox())!;
    const icon = (await bell.locator('mat-icon').boundingBox())!;
    const width = Math.min(count.x + count.width, icon.x + icon.width) - Math.max(count.x, icon.x);
    const height =
      Math.min(count.y + count.height, icon.y + icon.height) - Math.max(count.y, icon.y);
    // It may touch the corner of the icon, as such counts do.
    expect(Math.max(0, width) * Math.max(0, height)).toBeLessThan(icon.width * icon.height * 0.2);
    expect(count.x).toBeGreaterThanOrEqual(0);
  });

  test('a sent message has its date before its time', async ({ page }) => {
    await page.route('**/v1/notifications/deliveries?*', (route) =>
      route.fulfill({
        json: {
          ...{ page: 1, pageSize: 50, totalCount: 1 },
          items: [
            {
              ...{ id: 'd1', notificationId: 'n1', userId: 'u1', channel: 'Sms', attempts: 1 },
              ...{ templateKey: 'parents.invited', destination: '+9665******01', status: 'Sent' },
              ...{ createdAt: '2026-12-28T10:05:00Z', sentAt: null, lastError: null },
            },
          ],
        },
      }),
    );
    await signIn(page, AHMED);
    await page.goto('/notifications/deliveries');
    const when = page.getByRole('cell').filter({ hasText: '13:05' });
    await expect(when).toHaveText('28/12/2026 13:05');
    const at = await when.evaluate((cell) => {
      const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const text = texts.currentNode;
        const x = (part: string) => {
          const range = document.createRange();
          const at = text.textContent!.indexOf(part);
          range.setStart(text, at);
          range.setEnd(text, at + part.length);
          return range.getBoundingClientRect().x;
        };
        if (text.textContent!.trim()) return { date: x('28/12/2026'), time: x('13:05') };
      }
      return null;
    });
    expect(at).not.toBeNull();
    expect(at!.date).toBeLessThan(at!.time);
  });

  test('in My sessions each heading stands over its column', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/me/sessions');
    await expect(page.getByRole('cell').first()).toBeVisible();
    const ends = await page.locator('main table').evaluate((table) => {
      // In Arabic a text starts at the right.
      const startOf = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().right;
      };
      const of = (selector: string) => [...table.querySelectorAll(selector)].map(startOf);
      return { heads: of('thead th'), cells: of('tbody tr:first-child td') };
    });
    expect(ends.heads).toHaveLength(6);
    expect(ends.cells).toHaveLength(6);
    // The last column has the button, at the end of the line.
    for (const column of [0, 1, 2, 3, 4]) {
      expect(Math.abs(ends.heads[column] - ends.cells[column]), `${column}`).toBeLessThan(2);
    }
  });

  test('a disabled button in the title bar can be read', async ({ page }) => {
    await page.route('**/v1/notifications/me?*', (route) =>
      route.fulfill({ json: { unreadCount: 0, page: { items: [], page: 1, totalCount: 0 } } }),
    );
    await signIn(page, AHMED);
    await page.goto('/notifications');
    const button = page.locator('app-page-header button[aria-disabled="true"]');
    await expect(button).toBeVisible();
    const contrast = await button.evaluate((el) => {
      const canvas = document.createElement('canvas').getContext('2d', {
        willReadFrequently: true,
      })!;
      // Each colour lies over the one below it: the bar, the button, its text.
      const drawn: string[] = [];
      for (let at: Element | null = el; at; at = at.parentElement) {
        drawn.unshift(getComputedStyle(at).backgroundColor);
      }
      const luminance = () => {
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const paint = (colour: string) => {
        canvas.fillStyle = colour;
        canvas.fillRect(0, 0, 1, 1);
      };
      drawn.forEach(paint);
      const below = luminance();
      paint(getComputedStyle(el).color);
      const text = luminance();
      return (Math.max(below, text) + 0.05) / (Math.min(below, text) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe('a page with all the buttons that it can have keeps the design rules', () => {
  test('a catalog entry, whose menu gets the focus back', async ({ page, request }) => {
    test.setTimeout(180_000);
    const head = await asHeadSupervisor(page, request, 'design-entries');
    const { items } = await head.get<{ items: { id: string }[] }>(
      '/api/v1/catalog/checklists?status=active&page=1&pageSize=1',
    );
    await deactivate(head, RANGES, 'DSGA');
    // Far above the age of any student.
    const range = await make(head, RANGES, 'DSGA', {
      attributes: { startMonths: 1120, endMonths: 1130 },
    });
    // What was loaded waits for a review, and what is made by hand does not.
    await page.route(/\/v1\/catalog\/(checklists|age-ranges)\/[\w-]{36}$/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), reviewedAt: null } });
    });
    await keepsTheRules(page, [
      {
        path: `/catalog/checklists/${items[0].id}`,
        stays: ['Edit'],
        inMenu: ['Mark reviewed', 'Load a new version from Excel', 'Deactivate'],
      },
      {
        path: `/catalog/age-ranges/${range.id}`,
        stays: ['Edit'],
        inMenu: ['Mark reviewed', 'Deactivate', 'Delete'],
      },
    ]);

    await page.getByRole('menuitem', { name: 'Deactivate' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'More', exact: true })).toBeFocused();

    // The phone is turned while the menu is open, and then while the question is.
    await openMore(page);
    await page.setViewportSize({ width: 900, height: 390 });
    await expect(page.getByRole('menuitem')).toHaveText(['Mark reviewed', 'Deactivate', 'Delete']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Mark reviewed' })).toBeFocused();
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(page.getByRole('button', { name: 'More', exact: true })).toBeFocused();
    await chooseMore(page, 'Deactivate');
    await page.setViewportSize({ width: 900, height: 390 });
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'Deactivate' })).toBeFocused();
    await deactivate(head, RANGES, 'DSGA');
  });

  test('a conversation, for a Supervisor and for the Head Supervisor', async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(180_000);
    const { conversation: path } = await askedByAFather(request, {
      ...{ about: 'DesignActions', father: 'design-actions-father', offset: 300 },
    });
    const hessa = await newSession(browser);
    await signIn(hessa, HESSA);
    const stays = ['Audit', 'Close conversation', 'Refresh'];
    await keepsTheRules(hessa, [{ path, stays }]);
    await hessa.context().close();

    await asHeadSupervisor(page, request, 'design-actions');
    const inMenu = ['Audit', 'Move to another student', 'Hide conversation', 'Close conversation'];
    await keepsTheRules(page, [{ path, stays: ['Refresh'], inMenu }]);
  });

  test('the branch inbox, for a Supervisor', async ({ page }) => {
    test.setTimeout(90_000);
    await signIn(page, HESSA);
    await keepsTheRules(page, [
      {
        path: '/conversations/inbox',
        stays: ['New activity request'],
        inMenu: ['Response time', 'New conversation'],
      },
    ]);
  });

  test('an educational diagnosis, and a template for the IEP that comes of it', async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(180_000);
    const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'DesignDiagnosis');
    const head = await asHeadSupervisor(page, request, 'design-diagnosis');
    const { picked, rating, category } = await discipline(head, studentId, 'DD');
    const theirs = await newSession(browser);
    await signIn(theirs, MOHAMED);
    await switchBranch(theirs, /Riyadh Branch/);
    await startDiagnosis(page, theirs, studentId);
    const path = new URL(page.url()).pathname;

    // One that can still be cancelled can also be approved once every section is signed.
    await page.route(/\/api\/.*\/educational-diagnoses\/[\w-]{36}$/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), canApprove: true } });
    });
    await keepsTheRules(page, [
      { path, stays: ['Review and approve'], inMenu: ['Cancel the educational diagnosis'] },
    ]);
    await page.unrouteAll();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    await approveEligible(page, theirs, {
      discipline: picked.nameEn,
      item: rating.nameEn,
      category: category.nameEn,
    });
    await theirs.context().close();
    const iep = `/iep/ieps/${await draftOf(head, studentId)}`;
    await deactivate(head, TEMPLATES, 'DSGT');
    const { id } = await make(head, TEMPLATES, 'DSGT', {
      attributes: templateSettings(6, 'Shown'),
    });
    await keepsTheRules(page, [
      {
        path: `${iep}?template=${id}`,
        stays: ['Use this template for the IEP'],
        inMenu: ['Back to the templates'],
      },
    ]);
    await deactivate(head, TEMPLATES, 'DSGT');
  });

  test('an Active IEP, for a Supervisor', async ({ page, request, browser }) => {
    test.setTimeout(240_000);
    const { head, theirs, iepId, service, specialistId } = await startedDraft(
      { page, request, browser },
      { about: 'DesignActive', email: 'design-active', discipline: 'DA', service: 'E2EDEA' },
    );
    await theirs.context().close();
    await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
    await keepsTheRules(page, [
      {
        path: `/iep/ieps/${iepId}`,
        besideMoreOnDesktop: ['Diagnosis page', 'Change the age range', 'Print'],
        stays: ['Diagnosis page'],
        inMenu: [
          ...['Change the age range', 'Print', 'Prepare next IEP'],
          ...['Change the end date', 'End as completed', 'End as cancelled'],
        ],
      },
    ]);
  });

  test('a Draft of an IEP, whose title bar keeps the focus when a phone is turned', async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(180_000);
    const { theirs, iepId } = await startedDraft(
      { page, request, browser },
      { about: 'DesignTurned', email: 'design-turned', discipline: 'DT', service: 'E2EDET' },
    );
    await theirs.context().close();
    // While the menu is open, and then while a dialog from it is.
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/iep/ieps/${iepId}`);
    const toEnd = page.getByRole('button', { name: 'End or delete this draft' });
    const items = [
      'Change the age range or template',
      'Print',
      'End as cancelled',
      'Delete this draft',
    ];
    await openMore(page);
    await page.setViewportSize({ width: 900, height: 390 });
    await expect(page.getByRole('menuitem')).toHaveText(items);
    await page.keyboard.press('Escape');
    await expect(toEnd).toBeFocused();
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(page.getByRole('button', { name: 'More', exact: true })).toBeFocused();
    await chooseMore(page, 'End as cancelled');
    await page.setViewportSize({ width: 900, height: 390 });
    await page.getByRole('dialog').getByRole('button', { name: 'Keep the IEP as it is' }).click();
    await expect(toEnd).toBeFocused();
  });

  test('a progress report, as a Draft and published', async ({ page }) => {
    test.setTimeout(120_000);
    await page.route('**/api/v1/iep/reports/*', (route) =>
      route.fulfill({ json: reportFor(route.request().url().split('/').at(-1)!) }),
    );
    await signIn(page, HESSA);
    await keepsTheRules(page, [
      {
        path: '/iep/reports/Draft',
        stays: ['Publish'],
        inMenu: ['See what the guardian sees', 'Discard'],
      },
      {
        path: '/iep/reports/Published',
        stays: ['See what the guardian sees'],
        inMenu: ['Withdraw', 'Publish an updated version'],
      },
    ]);

    await page.goto('/iep/reports/Draft?view=guardian');
    await page.getByRole('link', { name: 'Back to the report' }).press('Enter');
    await expect(page.getByRole('button', { name: 'More', exact: true })).toBeFocused();
  });

  test('a group and a teacher, whose two have room', async ({ page, request }) => {
    test.setTimeout(120_000);
    const [group, teacher] = await pagesOfGroupAndTeacher(await ApiAs.signIn(request, AHMED));
    await signIn(page, AHMED);
    await switchBranch(page, /Riyadh/);
    await keepsTheRules(page, [
      { path: group, stays: ['Edit', 'Activate group'] },
      { path: teacher, stays: ['Open user account', 'Edit specialization'] },
    ]);
  });
});

test('in English the text of a field sits at the left, also Arabic text', async ({ page }) => {
  await signIn(page, AHMED);
  for (const path of ['/students/new', '/identity/roles/new', '/me']) {
    await page.goto(path);
    await expect(page.locator('input:not([type=file])').first()).toBeVisible();
    expect(await faults(page), path).toEqual([]);
  }
});

test('the main menu stands in groups, on a desktop and in the drawer of a phone', async ({
  page,
}) => {
  await signIn(page, AHMED);
  const menu = page.locator('app-sidebar').getByRole('navigation');
  const inGroup = (name: string) => menu.getByRole('list', { name, exact: true }).getByRole('link');
  const groups = async () => {
    await expect(menu.getByRole('link').first()).toHaveText('Home');
    await expect(inGroup('Students and education').first()).toHaveText('Students');
    await expect(inGroup('Organization')).toHaveText([
      'Organization',
      'Users',
      'Roles & permissions',
      'Security activity',
    ]);
    await expect(inGroup('System').last()).toHaveText('Configuration');
    // He holds every permission, but is no guardian.
    await expect(menu.getByRole('link', { name: 'My children' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: 'My contact details' })).toHaveCount(0);
  };
  await groups();

  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('#nav-toggle').click();
  await groups();
  await page.keyboard.press('Tab');
  await expect(inGroup('Students and education').first()).toBeFocused();
});

test('the catalog starts with a page of its lists, and each has the full width and a way back', async ({
  page,
}) => {
  await signIn(page, AHMED);
  await page.goto('/catalog');
  await page.locator('#catalog-search').fill('goal');
  await page.getByRole('main').getByRole('link', { name: 'Goals' }).first().click();
  await expect(page).toHaveURL(/\/catalog\/goals/);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Goals');
  await expect(page.locator('#module-nav')).toHaveCount(0);

  const above = page.getByRole('navigation', { name: 'Pages above this one' }).getByRole('link');
  await expect(above).toHaveText(['Special Education Catalog']);
  const link = (await above.boundingBox())!;
  expect(link.height).toBeGreaterThanOrEqual(24);
  expect(link.y + link.height).toBeLessThanOrEqual((await title.boundingBox())!.y + 1);
  // The list begins where the page does.
  const main = (await page.getByRole('main').boundingBox())!;
  const table = (await page.locator('app-data-table').first().boundingBox())!;
  expect(main.width - table.width).toBeLessThan(80);

  await above.click();
  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page.locator('#catalog-search')).toBeVisible();
});

test('the address of the IEP module leads to a page with a title', async ({ page }) => {
  await signIn(page, MOHAMED);
  await page.goto('/iep');
  await expect(page).not.toHaveURL(/\/iep$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

/** That the list of the sections works on this page: always in sight, with the current section marked and in sight in it. */
async function keepsItsSections(page: Page): Promise<void> {
  const list = page.locator('app-section-list nav');
  const entries = list.getByRole('button');
  const current = list.locator('[aria-current=true]');
  await expect(current).toHaveText((await entries.first().textContent())!);

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(current).toHaveText((await entries.last().textContent())!);
  await expect(current).toBeInViewport({ ratio: 1 });

  const third = entries.nth(2);
  await third.click();
  await expect(third).toHaveAttribute('aria-current', 'true');
  await expect(current).toHaveCount(1);
  await expect(third).toBeInViewport({ ratio: 1 });
  // The title has the focus, and nothing covers it.
  const isFree = await page.evaluate(() => {
    const title = document.activeElement!;
    const { x, y, width, height } = title.getBoundingClientRect();
    return title.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(isFree).toBe(true);
}

test.describe('a page with a list of its sections', () => {
  test.describe('in Arabic', () => {
    test.use({ language: 'ar' });

    test('the file of a student is read as text, and its form keeps Save in reach', async ({
      page,
      request,
    }) => {
      const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'DesignFile');
      await signIn(page, AHMED);
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/students/${studentId}`);
        await expect(page.getByRole('tab', { name: 'البيانات الشخصية' })).toBeVisible();
        await expect(page.locator('app-skeleton')).toHaveCount(0);
        expect(await faults(page), `overview at ${width} px`).toEqual([]);
        // What happens before the tab is opened does not count as reading it.
        await page.setViewportSize({ width, height: 860 });
        await page.setViewportSize({ width, height: 900 });
        await page.getByRole('tab', { name: 'البيانات الشخصية' }).click();
        const personal = page.locator('app-file-personal');
        await expect(personal.locator('dt').first()).toBeVisible();
        await expect(personal.locator('input')).toHaveCount(0);
        expect(await faults(page), `text at ${width} px`).toEqual([]);
        await keepsItsSections(page);
        await expectNoViolations(page, `the file as text at ${width} px`);

        await personal.getByRole('button', { name: 'تعديل' }).click();
        await expect(personal.locator('#nameAr-first')).toBeFocused();
        for (const name of ['حفظ', 'إلغاء']) {
          await expect(personal.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
        }
        expect(await faults(page), `form at ${width} px`).toEqual([]);
        await keepsItsSections(page);
        await expectNoViolations(page, `the file as a form at ${width} px`);
      }
    });
  });

  test('an IEP shows all its sections and what its activation needs', async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(180_000);
    const { iepId } = await startedDraft(
      { page, request, browser },
      { about: 'DesignIep', email: 'design-iep', discipline: 'DI', service: 'E2EDES' },
    );
    // The way to the Draft goes through pages in English.
    await page.getByRole('button', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/iep/ieps/${iepId}`);
      await expect(page.locator('app-care-team-card')).toBeVisible();
      const needs = page.locator('app-activation-needs');
      await expect(needs.getByRole('heading')).toHaveText('ما يلزم قبل التفعيل: 3');
      expect(await faults(page), `at ${width} px`).toEqual([]);
      await keepsItsSections(page);
      await expectNoViolations(page, `the IEP at ${width} px`);

      await needs.getByRole('button', { name: 'لم يُختر مكان التعلم.' }).click();
      await expect(page.getByRole('heading', { name: 'مكان التعلم' })).toBeFocused();
    }
  });
});

test('every message that the API can send has a name in both languages', async ({ request }) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const templates = await ahmed.get<{ key: string }[]>('/api/v1/notifications/templates');
  expect(templates.length).toBeGreaterThan(50);
  const names: Record<string, Record<string, string>> = { ar: ar.keys, en: en.keys };
  const missing = [...new Set(templates.map(({ key }) => key))].flatMap((key) =>
    ['ar', 'en']
      .filter((language) => !names[language][key.replace('.', '_')]?.trim())
      .map((language) => `${key} (${language})`),
  );
  expect(missing).toEqual([]);
});

for (const { language, wednesday, sunday, nextWeek } of [
  { language: 'ar', wednesday: 'الأربعاء', sunday: 'الأحد', nextWeek: 'الأسبوع التالي' },
  { language: 'en', wednesday: 'Wednesday', sunday: 'Sunday', nextWeek: 'Next week' },
] as const) {
  test.describe(`in ${language}`, () => {
    test.use({ language });

    test('on a phone the Class Schedule opens on today, and another week or month on its first day', async ({
      page,
    }) => {
      // The days are given, because today can be a day without school.
      const day = (date: string, isPast: boolean) => ({
        ...{ date, isSchoolDay: true, dayOffNameAr: null, dayOffNameEn: null, isPast },
      });
      const student = {
        ...{ id: 's1', studentNumber: 'RA-1', fullNameAr: 'سالم الحربي', fullNameEn: 'Salem' },
        ...{ gradeId: null, class: null, programId: null, services: [] },
      };
      const weekOf = (days: object[], startDate: string, endDate: string) => ({
        schedule: {
          ...{
            startDate,
            endDate,
            today: '2026-04-08',
            isOver: false,
            state: 'None',
            version: null,
          },
          ...{ approvedBy: null, approvedAt: null, schoolDayMinutes: 300, nextStep: null },
        },
        ...{ days, students: [student], items: [], grades: [], programs: [], rooms: [] },
        teachers: [{ id: 't1', fullName: 'منى', fullNameEn: 'Mona', days: [] }],
      });
      const now = weekOf(
        ['05', '06', '07', '08', '09'].map((d) => day(`2026-04-${d}`, d < '08')),
        ...(['2026-04-05', '2026-04-09'] as const),
      );
      const next = weekOf(
        ['12', '13', '14', '15', '16'].map((d) => day(`2026-04-${d}`, false)),
        ...(['2026-04-12', '2026-04-16'] as const),
      );
      await page.route(/\/api\/.*\/class-schedule(\?|$)/, (route) =>
        route.fulfill({ json: route.request().url().includes('week=') ? next : now }),
      );
      const monthOf = (...weeks: string[][]) => ({
        today: '2026-04-08',
        days: weeks.flat().map((date) => ({ ...day(date, false), sessions: 1 })),
        weeks: weeks.map((days) => ({
          ...{ startDate: days[0], endDate: days.at(-1), state: 'None', version: null },
          ...{ draftPlaces: 0, isOver: false },
        })),
      });
      const april = monthOf(
        ['05', '06', '07', '08', '09'].map((d) => `2026-04-${d}`),
        ['12', '13', '14', '15', '16'].map((d) => `2026-04-${d}`),
      );
      const may = monthOf(['03', '04', '05', '06', '07'].map((d) => `2026-05-${d}`));
      await page.route(/\/api\/.*\/class-schedule\/months\//, (route) =>
        route.fulfill({ json: route.request().url().endsWith('2026-05') ? may : april }),
      );
      await page.setViewportSize({ width: 390, height: 900 });
      await signIn(page, HESSA);

      /** Whether the whole column of a day can be seen beside the names, which stay at the start. */
      const isInView = (day: string) =>
        page
          .getByRole('table')
          .getByRole('columnheader')
          .filter({ hasText: day })
          .evaluate((head, isRtl) => {
            const names = head.parentElement!.firstElementChild!.getBoundingClientRect();
            const frame = head.closest('.scroll')!.getBoundingClientRect();
            const { left, right } = head.getBoundingClientRect();
            return isRtl
              ? right <= names.left + 1 && left >= frame.left - 1
              : left >= names.right - 1 && right <= frame.right + 1;
          }, language === 'ar');
      for (const address of ['/iep/class-schedule', '/iep/class-schedule?by=teacher']) {
        await page.goto(address);
        await expect.poll(() => isInView(wednesday)).toBe(true);
        await page.getByRole('button', { name: nextWeek }).click();
        await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('12/04/2026');
        await expect.poll(() => isInView(sunday)).toBe(true);
      }
      await page.goto('/iep/class-schedule?view=month&month=2026-04');
      await expect.poll(() => isInView(wednesday)).toBe(true);
      await page.goto('/iep/class-schedule?view=month&month=2026-05');
      await expect.poll(() => isInView(sunday)).toBe(true);
    });
  });
}
