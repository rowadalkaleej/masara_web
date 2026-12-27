import { Browser, Locator, Page } from '@playwright/test';
import { expect, run } from '../support';

/** What the specs do on the page of a session and under "My sessions", on a phone. */

/** A phone in one hand, with a finger and no mouse. */
export async function newPhone(browser: Browser, language: 'ar' | 'en' = 'en'): Promise<Page> {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await context.addInitScript((lang) => localStorage.setItem('masara.lang', lang), language);
  return context.newPage();
}

/** The card of an objective on the board. */
export const card = (page: Page, objective: string) =>
  page.locator('app-objective-card').filter({ hasText: objective });
export const press = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole('button', { name, exact: typeof name === 'string' }).tap();
const escaped = (part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A text whose parts are apart for the direction they are read in, with marks that nobody sees. */
export const shown = (text: string) =>
  new RegExp(text.split(' ').map(escaped).join('[\\s\\u2066-\\u2069]+'));
/** The line above the board, and the title of the session that fills a page. */
export const running = (page: Page) =>
  page.getByRole('heading', { name: /^Running since \W*\d\d:\d\d\W*$/ });

/** From the session that fills the page to its board. */
export async function toBoard(page: Page): Promise<void> {
  await expect(running(page)).toBeFocused();
  await page.getByRole('link', { name: 'Record', exact: true }).tap();
  await expect(page.locator('app-session-board')).toBeVisible();
  await expect(running(page)).toBeFocused();
}

/** The card of this student of the run under "My sessions", which other specs fill too. */
export async function studentIn(page: Page, about: string): Promise<Locator> {
  await page.goto('/iep/sessions');
  const student = page.locator('section.card').filter({
    has: page.locator('h2').filter({ hasText: `${about} ${run}` }),
  });
  const more = page.getByRole('button', { name: 'Show more students' });
  await expect(async () => {
    if (!(await student.count()) && (await more.count())) await more.tap({ timeout: 1000 });
    await expect(student).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  return student;
}
