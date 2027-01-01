import AxeBuilder from '@axe-core/playwright';
import {
  APIRequestContext,
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
  expect,
  test as base,
} from '@playwright/test';

/** Demo users seeded by the API (BRD fixture). */
export const AHMED = 'ahmed@demo.masara.local';
export const SARA = 'sara@demo.masara.local';
export const MOHAMED = 'mohamed@demo.masara.local';
/** Mohamed as the pages show that name. */
export const MOHAMED_NAME = 'Mohamed Al-Otaibi';
/** Also seeded by the API, but not from the BRD: a Supervisor of the Riyadh branch only. */
export const HESSA = 'hessa@demo.masara.local';

/** The Platform Administrator the API seeds from MASARA_SEED_ADMIN_EMAIL and MASARA_SEED_ADMIN_PASSWORD. */
export function admin(): { email: string; password: string } {
  const email = process.env['MASARA_SEED_ADMIN_EMAIL'] ?? 'admin@masara.test';
  const password = process.env['MASARA_SEED_ADMIN_PASSWORD'];
  if (!password) {
    throw new Error(
      'Set MASARA_SEED_ADMIN_PASSWORD to the administrator password the API was seeded with.',
    );
  }
  return { email, password };
}

export function demoPassword(): string {
  const password = process.env['MASARA_SEED_DEMO_PASSWORD'];
  if (!password) {
    throw new Error('Set MASARA_SEED_DEMO_PASSWORD to the demo password the API was seeded with.');
  }
  return password;
}

/**
 * A suffix that keeps records from one run apart from the next against the same database. It always holds letters and a digit. In some runs
 * the time alone has no digit. It then looks like a word, and `TextLangDirective` reads a name with it in another way, so a fault beside a code
 * in small letters would show in some runs only. The digit is the same each time, so two runs differ as much as their times do.
 */
export const run = `${Date.now().toString(36)}7`;

/** What a history must not show: an id, a time stamp, an empty list as code. */
export const RAW = /[0-9a-f]{8}-[0-9a-f]{4}-|\d{4}-\d\d-\d\dT|\[\]/;

const used = new Set<string>();

/** The specs of a run share its suffix, so two that choose the same prefix would make the same value. */
function once(value: string, call: string): string {
  if (used.has(value)) {
    throw new Error(`${call} is already used in this run. Choose another prefix.`);
  }
  used.add(value);
  return value;
}

/** A code for an entry of this run, in the form the API asks for. Each entry needs a prefix that no other spec uses. */
export function code(prefix: string): string {
  const value = `${prefix}${run}`.toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Its end tells two runs apart, so nothing is cut off.
  if (value.length > 20) throw new Error(`code('${prefix}') is longer than 20 characters.`);
  return once(value, `code('${prefix}')`);
}

/** An email address for a person of this run. Each person needs a prefix that no other spec uses. */
export function uniqueEmail(prefix: string, domain = 'demo.masara.local'): string {
  // eslint-disable-next-line no-restricted-syntax -- the one place that makes them
  return once(`${prefix}.${run}@${domain}`, `uniqueEmail('${prefix}')`);
}

/**
 * What runs each night in Firefox and WebKit too: `test('…', { tag: EVERY_BROWSER }, …)`, or the same on a `test.describe`. Chromium
 * runs every test.
 */
export const EVERY_BROWSER = '@every-browser';

type Language = 'ar' | 'en';

/** Every page starts in English unless a spec asks for Arabic with `test.use({ language: 'ar' })`. */
export const test = base.extend<{ language: Language }>({
  language: ['en', { option: true }],
  page: async ({ page, language }, use) => {
    await page.addInitScript((lang) => {
      if (!localStorage.getItem('masara.lang')) {
        localStorage.setItem('masara.lang', lang);
      }
    }, language);
    await use(page);
  },
});

export { expect };

export async function signIn(page: Page, email: string, password = demoPassword()): Promise<void> {
  await page.goto('/auth/sign-in');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
}

/**
 * Signs in as a new Head Supervisor: administrators read the special education catalog and do not change it. `name` is
 * used once in a run. Answers with the API as the same person.
 */
export async function asHeadSupervisor(
  page: Page,
  request: APIRequestContext,
  name: string,
): Promise<ApiAs> {
  const email = uniqueEmail(name);
  const password = 'Catalog#2026-pass';
  const api = await (await ApiAs.signIn(request, AHMED)).createHeadSupervisor(email, password);
  await signIn(page, email, password);
  return api;
}

/** A second, separate browser session, as another person on another computer. */
export async function newSession(
  browser: Browser,
  language: Language = 'en',
  options: BrowserContextOptions = {},
): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-US', ...options });
  await context.addInitScript((lang) => localStorage.setItem('masara.lang', lang), language);
  return context.newPage();
}

/**
 * Waits for what is on the page only for a moment. A message (snack bar) that has just opened holds its Close button in an
 * `aria-hidden` element until Material announces it, and what still fades has too little contrast.
 */
async function settle(page: Page): Promise<void> {
  await expect(
    page.locator('mat-snack-bar-container .mat-mdc-snack-bar-label > [aria-hidden="true"]'),
  ).toHaveCount(0);
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished),
    ).then(() => undefined),
  );
}

/**
 * No WCAG A or AA violation on the page, or in the part of it that `include` selects. A message can open or fade while axe
 * looks, so a violation counts only when it is still there in the next looks.
 */
export async function expectNoViolations(
  page: Page,
  where: string,
  include?: string,
): Promise<void> {
  await expect(async () => {
    await settle(page);
    const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
    const results = await (include ? axe.include(include) : axe).analyze();
    const found = results.violations.map(
      (v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`,
    );
    expect(found, found.join('\n')).toEqual([]);
  }).toPass({ timeout: 10_000 });
}

/**
 * Opens an address whose page has to receive something live. What is told before its connection is open does not reach it, and the
 * messages can be on the page earlier.
 */
export async function openLive(page: Page, path: string): Promise<void> {
  const connected = page.waitForResponse((r) => r.url().endsWith('/conversations/live') && r.ok());
  await page.goto(path);
  await connected;
}

/** A setting's row on a settings screen, opening its category tab first. */
export async function settingRow(page: Page, category: string, key: string) {
  await page.getByRole('tab', { name: category, exact: true }).click();
  const row = page.locator(`li[data-key="${key}"]`);
  await expect(row).toBeVisible();
  return row;
}

/**
 * Picks `option` from a mat-select. While the list has no options yet, mat-select ignores the click that should open it
 * and does not open later, so it is clicked until it is open.
 */
export async function choose(
  select: Locator,
  option: string | RegExp,
  { exact = false } = {},
): Promise<void> {
  await expect(async () => {
    if ((await select.getAttribute('aria-expanded')) !== 'true') {
      // A list that opened late covers the page: the click must give up, so that the next try sees it is open.
      await select.click({ timeout: 1000 });
    }
    await expect(select).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
  }).toPass();
  // eslint-disable-next-line no-restricted-syntax -- the list is open here
  await select.page().getByRole('option', { name: option, exact }).click();
}

/**
 * The dialog that was just opened, once it has the focus. It takes the focus when its opening animation ends: what is typed
 * before that can end in its first field. On an iPhone a dialog without a field has the focus itself, and not one of its buttons.
 */
export async function openedDialog(page: Page, name?: string | RegExp): Promise<Locator> {
  const dialog = page.getByRole('dialog', { name });
  const any = dialog.locator('xpath=descendant-or-self::*');
  await expect(page.locator(':focus').and(any)).toHaveCount(1);
  return dialog;
}

/** The main menu, which is opened first where it is a drawer, as on a phone. */
export async function openMainMenu(page: Page): Promise<Locator> {
  await page.locator('app-header').waitFor();
  const toggle = page.locator('#nav-toggle');
  const menu = page.locator('app-sidebar');
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(menu.getByRole('link').first()).toBeFocused();
  }
  return menu;
}

/**
 * Makes each press on a button, a link or a check box take the focus to what is around it, as Safari does on a Mac and on an iPhone.
 * The WebKit of these tests runs on Linux and gives the focus to what is pressed.
 */
export async function pressAsInSafari(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('mousedown', (event) => {
      const target = event.target as Element;
      if (!target.closest('button, a[href], [type=checkbox], [type=radio]')) return;
      event.preventDefault();
      const around = target.closest<HTMLElement>('[tabindex]:not(button, a, input)');
      if (around) around.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement | null)?.blur();
    });
  });
}

/** Opens the menu "More" of the title bar, as on the student file, and answers with it. */
export async function openMore(page: Page): Promise<Locator> {
  await page.locator('app-page-header').getByRole('button', { name: 'More', exact: true }).click();
  return page.getByRole('menu');
}

/** Chooses what the menu "More" of the title bar has under this name. */
export async function chooseMore(page: Page, name: string): Promise<void> {
  await (await openMore(page)).getByRole('menuitem', { name, exact: true }).click();
}

/**
 * Types into a field that opens a list. In WebKit `fill` alone leaves the field where it is, at the end of the window or behind the
 * buttons there, and the list would open below the window. When a person types, WebKit scrolls.
 *
 * It waits for the answer. Until then the list has one entry, "Searching", which is disabled. What is clicked after that stays where it is.
 */
export async function searchIn(field: Locator, text: string): Promise<void> {
  await field.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await field.fill(text);
  const options = field.page().getByRole('option', { disabled: false });
  await expect(options.filter({ hasText: text })).not.toHaveCount(0);
  await expect(options.filter({ hasNotText: text })).toHaveCount(0);
}

/**
 * Types a day like `2026-03-01` into a date field. The field reads that form whatever date format the school has, which another spec
 * may have changed, and then shows the day in that format.
 */
export async function fillDate(field: Locator, day: string): Promise<void> {
  await field.fill(day);
}

/** Opens the row's editor, picks `option` from its list and saves. */
export async function chooseSetting(
  page: Page,
  row: Locator,
  button: string,
  option: string,
): Promise<void> {
  await row.getByRole('button', { name: button }).click();
  const dialog = page.getByRole('dialog');
  await choose(dialog.locator('#setting-value'), option, { exact: true });
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Setting saved.')).toBeVisible();
  await expect(dialog).toHaveCount(0);
}

/** Picks a branch in the header's branch switcher. */
export async function switchBranch(page: Page, name: RegExp): Promise<void> {
  await page.locator('app-branch-switcher button').click();
  await page.getByRole('menuitem', { name }).click();
  await expect(page.locator('app-branch-switcher button')).toContainText(name);
}

/** The Branch Managers that `ApiAs` made, by branch: their email addresses. */
const managers = new Map<string, string>();

/** Calls the API as a demo user, for setting up data the spec is not about. */
export class ApiAs {
  private constructor(
    private readonly request: APIRequestContext,
    private readonly token: string,
  ) {}

  static async signIn(request: APIRequestContext, email: string, password = demoPassword()) {
    const response = await request.post('/api/v1/identity/auth/login', {
      data: { email, password },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const body = (await response.json()) as { accessToken: string };
    return new ApiAs(request, body.accessToken);
  }

  /** What a new user does first: without it they reach nothing. */
  static async replaceTemporaryPassword(
    request: APIRequestContext,
    email: string,
    temporaryPassword: string,
    password: string,
  ): Promise<void> {
    const self = await ApiAs.signIn(request, email, temporaryPassword);
    await self.send('post', '/api/v1/identity/auth/change-password', {
      currentPassword: temporaryPassword,
      newPassword: password,
    });
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.request.get(path, { headers: this.headers() });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()) as T;
  }

  /** With `seen`, only over that version of what it changes. */
  async post<T>(path: string, data: unknown, seen?: number): Promise<T> {
    const headers = this.headers();
    if (seen !== undefined) headers['If-Match'] = `"${seen}"`;
    const response = await this.request.post(path, { headers, data });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()) as T;
  }

  /** A request whose answer has no body to read (204). */
  async send(method: 'post' | 'put', path: string, data: unknown): Promise<void> {
    const response = await this.request[method](path, { headers: this.headers(), data });
    expect(response.ok(), await response.text()).toBeTruthy();
  }

  /** Sets a setting's value at a level, e.g. `localization.calendar/global` or `…/branches/{id}`. */
  async setSetting(path: string, value: unknown): Promise<void> {
    await this.send('put', `/api/v1/configuration/settings/${path}`, { value });
  }

  /** Removes a branch value; nothing happens when there is none. */
  async removeSetting(path: string): Promise<void> {
    const response = await this.request.delete(`/api/v1/configuration/settings/${path}`, {
      headers: this.headers(),
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }

  /** The shell's value of `key` (a localization setting) while working in `branchId`. */
  async effective(key: string, branchId: string): Promise<unknown> {
    const response = await this.request.get('/api/v1/configuration/settings/effective', {
      headers: { ...this.headers(), 'X-Branch-Id': branchId },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return ((await response.json()) as Record<string, unknown>)[key];
  }

  async branchId(code: string): Promise<string> {
    const page = await this.get<{ items: { id: string; code: string }[] }>(
      '/api/v1/organization/branches?pageSize=100',
    );
    const branch = page.items.find((b) => b.code === code);
    expect(branch, `branch ${code}`).toBeTruthy();
    return branch!.id;
  }

  async roleId(systemKey: string): Promise<string> {
    const page = await this.get<{ items: { id: string; systemKey: string | null }[] }>(
      '/api/v1/identity/roles?pageSize=100',
    );
    const role = page.items.find((r) => r.systemKey === systemKey);
    expect(role, `role ${systemKey}`).toBeTruthy();
    return role!.id;
  }

  /** Creates a user with a temporary password and the given branch roles. A Supervisor works at once: their appointment is approved. */
  async createUser(
    name: string,
    email: string,
    assignments: { roleId: string; branchId: string | null }[],
  ): Promise<{ id: string; temporaryPassword: string }> {
    const created = await this.post<{ user: { id: string }; temporaryPassword: string }>(
      '/api/v1/identity/users',
      { fullName: name, email, preferredLanguage: 'en', assignments, sendInvitation: false },
    );
    await this.approveAppointments(created.user.id);
    return { id: created.user.id, temporaryPassword: created.temporaryPassword };
  }

  /** Approves what waits for this user, as a Branch Manager of each branch. */
  async approveAppointments(userId: string): Promise<void> {
    const { waitingAppointments } = await this.get<{
      waitingAppointments: { id: string; branch: { id: string; code: string } }[];
    }>(`/api/v1/identity/users/${userId}/access`);
    for (const { id, branch } of waitingAppointments) {
      const manager = await this.managerOf(branch);
      await manager.send('post', `/api/v1/identity/supervisor-appointments/${id}/approve`, {});
    }
  }

  /** The demo data has a Branch Manager in Riyadh only. Another branch gets one when a spec first needs them. */
  private async managerOf(branch: { id: string; code: string }): Promise<ApiAs> {
    if (branch.code === 'RUH') return ApiAs.signIn(this.request, SARA);
    const password = 'Manager#2026-pass';
    let email = managers.get(branch.id);
    if (!email) {
      email = uniqueEmail(`manager-${branch.code.toLowerCase()}`);
      const { temporaryPassword } = await this.createUser(`Manager ${branch.code}`, email, [
        { roleId: await this.roleId('branch_manager'), branchId: branch.id },
      ]);
      await ApiAs.replaceTemporaryPassword(this.request, email, temporaryPassword, password);
      managers.set(branch.id, email);
    }
    return ApiAs.signIn(this.request, email, password);
  }

  /** Creates a Head Supervisor, the only maintainer of the special education catalog, ready to sign in. */
  async createHeadSupervisor(email: string, password: string): Promise<ApiAs> {
    const { temporaryPassword } = await this.createUser(`Head Supervisor ${run}`, email, [
      { roleId: await this.roleId('special_education_supervisor'), branchId: null },
    ]);
    await ApiAs.replaceTemporaryPassword(this.request, email, temporaryPassword, password);
    return ApiAs.signIn(this.request, email, password);
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.token}` };
  }
}

/** Registers an applicant of the Riyadh branch, with `about` in the family name. Answers with their id. */
export async function applicant(api: ApiAs, about: string): Promise<string> {
  const branchId = await api.branchId('RUH');
  const nationalities = await api.get<{ id: string; code: string }[]>(
    '/api/v1/students/lists/nationalities',
  );
  const student = await api.post<{ id: string }>('/api/v1/students', {
    branchId,
    student: {
      nameAr: {
        first: 'طالب',
        father: 'تجريبي',
        grandfather: null,
        family: `اختبار ${about} ${run}`,
      },
      nameEn: { first: 'Student', father: 'Test', grandfather: null, family: `${about} ${run}` },
      gender: 'Male',
      nationalityId: nationalities.find((n) => n.code === 'SA')!.id,
      idType: 'NationalId',
      idNumber: `2${String(Date.now() % 1_000_000_000).padStart(9, '0')}`,
      dateOfBirth: '2016-03-10',
      primaryLanguage: 'Arabic',
    },
  });
  return student.id;
}

/** A day as `yyyy-MM-dd`, this many days from today where the school is, which can be a day ahead of UTC. */
export const dayFromNow = (days: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(
    new Date(Date.now() + days * 86_400_000),
  );

interface OpenYear {
  id: string;
  nameEn: string;
  terms: { id: string; nameEn: string; startDate: string; endDate: string }[];
}

/** The academic year that is open, with its terms. One with a term around today is made when there is none. */
export async function openYear(api: ApiAs): Promise<OpenYear> {
  const path = '/api/v1/education/academic-years';
  const years = await api.get<{ id: string; status: string }[]>(path);
  let id = years.find((y) => y.status === 'Active')?.id;
  if (!id) {
    const tag = run.toUpperCase();
    const days = { startDate: dayFromNow(-60), endDate: dayFromNow(240) };
    const names = { nameAr: `عام مفتوح ${tag}`, nameEn: `Open year ${tag}` };
    ({ id } = await api.post<{ id: string }>(path, { ...names, ...days }));
    const term = { nameAr: `الفصل ${tag}`, nameEn: `Term ${tag}`, ...days };
    await api.post(`${path}/${id}/terms`, term);
    await api.post(`${path}/${id}/activate`, {});
  }
  return { ...(await api.get<Omit<OpenYear, 'id'>>(`${path}/${id}`)), id };
}

/** The requests of a page that `holdRequests` holds. */
export interface HeldRequests {
  /** How many were sent since. */
  sent(): number;
  /** Answers those that wait with 503. Later ones reach the API. */
  refuse(): void;
  /** Lets those that wait go on to the API, and later ones too. */
  release(): void;
}

/** Keeps the requests to this address waiting, so that a test can look at the page while one is sent. */
export async function holdRequests(page: Page, url: RegExp, method: string): Promise<HeldRequests> {
  let sent = 0;
  let isHeld = true;
  let decide!: (isRefused: boolean) => void;
  const decision = new Promise<boolean>((resolve) => (decide = resolve));
  await page.route(url, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    sent++;
    if (!isHeld || !(await decision)) return route.fallback();
    await route.fulfill({ status: 503, json: { code: 'test.unavailable' } });
  });
  const end = (isRefused: boolean) => {
    isHeld = false;
    decide(isRefused);
  };
  return { sent: () => sent, refuse: () => end(true), release: () => end(false) };
}

/** Tells which titles got the focus since it was asked last. A screen reader reads each of them. */
export async function countTitles(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const read: string[] = [];
    Object.assign(window, { titlesRead: read });
    document.addEventListener('focusin', ({ target }) => {
      if (target instanceof HTMLHeadingElement) read.push(target.textContent.trim());
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { titlesRead: string[] }).titlesRead.splice(0));
}
