import { APIRequestContext, Browser, Page, expect, test as base } from '@playwright/test';

/** Demo users seeded by the API (BRD fixture). */
export const AHMED = 'ahmed@demo.masara.local';
export const SARA = 'sara@demo.masara.local';
export const MOHAMED = 'mohamed@demo.masara.local';

export function demoPassword(): string {
  const password = process.env['MASARA_SEED_DEMO_PASSWORD'];
  if (!password) {
    throw new Error('Set MASARA_SEED_DEMO_PASSWORD to the demo password the API was seeded with.');
  }
  return password;
}

/** A suffix that keeps records from one run apart from the next against the same database. */
export const run = Date.now().toString(36);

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

/** A second, separate browser session, as another person on another computer. */
export async function newSession(browser: Browser, language: Language = 'en'): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-US' });
  await context.addInitScript((lang) => localStorage.setItem('masara.lang', lang), language);
  return context.newPage();
}

/** Picks a branch in the header's branch switcher. */
export async function switchBranch(page: Page, name: RegExp): Promise<void> {
  await page.locator('app-branch-switcher button').click();
  await page.getByRole('menuitem', { name }).click();
  await expect(page.locator('app-branch-switcher button')).toContainText(name);
}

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

  async get<T>(path: string): Promise<T> {
    const response = await this.request.get(path, { headers: this.headers() });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()) as T;
  }

  async post<T>(path: string, data: unknown): Promise<T> {
    const response = await this.request.post(path, { headers: this.headers(), data });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()) as T;
  }

  /** A request whose answer has no body to read (204). */
  async send(method: 'post' | 'put', path: string, data: unknown): Promise<void> {
    const response = await this.request[method](path, { headers: this.headers(), data });
    expect(response.ok(), await response.text()).toBeTruthy();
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

  /** Creates a user with a temporary password and the given branch roles. */
  async createUser(
    name: string,
    email: string,
    assignments: { roleId: string; branchId: string | null }[],
  ): Promise<{ id: string; temporaryPassword: string }> {
    const created = await this.post<{ user: { id: string }; temporaryPassword: string }>(
      '/api/v1/identity/users',
      { fullName: name, email, preferredLanguage: 'en', assignments, sendInvitation: false },
    );
    return { id: created.user.id, temporaryPassword: created.temporaryPassword };
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.token}` };
  }
}
