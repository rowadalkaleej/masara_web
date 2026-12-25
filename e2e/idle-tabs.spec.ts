import { BrowserContext, Page, Route } from '@playwright/test';
import { expect, test } from './support';

const MINUTE = 60_000;
const IDLE_MINUTES = 60;
/** How long the API still takes a refresh token that it has already replaced. */
const REUSE_LEEWAY_MS = 30_000;

/**
 * One session of the API, simulated: the idle limit, and the refresh token that each refresh replaces. Its clock is the
 * test's, so that an hour passes in seconds. This spec needs no running API.
 */
class SimulatedApi {
  now = Date.now();
  readonly refused: ('idle' | 'reused')[] = [];
  private lastActivity = this.now;
  private token = 0;
  private replacedAt = 0;
  /** What the browser would send: the tabs share the cookie. */
  private cookie = 0;

  readonly answer = async (route: Route): Promise<void> => {
    const url = route.request().url();
    if (url.endsWith('/auth/refresh')) return this.refresh(route);
    if (url.includes('/me/permissions')) {
      const staff = { portal: 'staff', portals: ['staff'], isGuardian: false };
      return route.fulfill({ json: { branchId: null, permissions: [], ...staff } });
    }
    if (url.includes('/notifications/me')) {
      return route.fulfill({ json: { unreadCount: 0, page: { items: [] } } });
    }
    return route.fulfill({ json: [] });
  };

  private get ends(): number {
    return this.lastActivity + IDLE_MINUTES * MINUTE;
  }

  private async refresh(route: Route): Promise<void> {
    const sent = this.cookie;
    // Long enough for requests of several tabs to meet.
    await new Promise((resolve) => setTimeout(resolve, 80));
    const isReplaced = sent === this.token - 1 && this.now - this.replacedAt <= REUSE_LEEWAY_MS;
    const isKnown = sent === this.token || isReplaced;
    if (!isKnown || this.now >= this.ends) {
      this.refused.push(isKnown ? 'idle' : 'reused');
      return route.fulfill({ status: 401, json: { code: 'auth.session_expired' } });
    }
    const idleSeconds = (route.request().postDataJSON() as { idleSeconds?: number } | null)
      ?.idleSeconds;
    if (idleSeconds !== undefined) {
      this.lastActivity = Math.max(this.lastActivity, this.now - idleSeconds * 1000);
    }
    this.cookie = ++this.token;
    this.replacedAt = this.now;
    return route.fulfill({
      json: {
        accessToken: `t${this.token}`,
        expiresAt: new Date(this.now + 15 * MINUTE).toISOString(),
        user: { id: 'u1', fullName: 'Sara', email: 'sara@demo.masara.local' },
        sessionEndsInSeconds: (this.ends - this.now) / 1000,
        activityExtendsSession: true,
      },
    });
  }
}

async function pass(context: BrowserContext, api: SimulatedApi, minutes: number): Promise<void> {
  for (let i = 0; i < minutes * 2; i++) {
    api.now += MINUTE / 2;
    await context.clock.runFor(MINUTE / 2);
    // The answers come in real time.
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const warning = (tab: Page) => tab.getByRole('alertdialog');

test('three idle tabs are warned, stay together, and are signed out together', async ({
  context,
}) => {
  const api = new SimulatedApi();
  await context.clock.install({ time: api.now });
  await context.route('**/api/**', api.answer);
  const tabs: Page[] = [];
  for (let i = 0; i < 3; i++) {
    const tab = await context.newPage();
    await tab.goto('/');
    await expect(tab).not.toHaveURL(/sign-in/);
    await expect(tab.getByRole('button', { name: /Sara/ })).toBeVisible();
    tabs.push(tab);
  }

  // All of them refresh at the same moment here. None may be taken for a stolen token.
  await pass(context, api, 58.5);
  expect(api.refused).toEqual([]);
  for (const tab of tabs) await expect(warning(tab)).toBeVisible();

  await warning(tabs[1]).getByRole('button').click();
  await pass(context, api, 1);
  for (const tab of tabs) await expect(warning(tab)).toHaveCount(0);

  await pass(context, api, 62);
  for (const tab of tabs) await expect(tab).toHaveURL(/sign-in/);
  expect(new Set(api.refused)).toEqual(new Set(['idle']));
});
