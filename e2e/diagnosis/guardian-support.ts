import { APIRequestContext, Page } from '@playwright/test';
import { ApiAs, expect, run, uniqueEmail } from '../support';

/** What the specs of a guardian in the diagnosis start from. */

export const GUARDIAN_PASSWORD = 'Guardian#2026-pass';

/** Ten digits of this run, so ID numbers and phones stay unique against the same database. */
function digits(offset: number): string {
  return String((Date.now() + offset) % 1_000_000_000).padStart(9, '0');
}

export interface Guardian {
  email: string;
  phone: string;
}

/** The student's father, ready to sign in. `key` is used once in a run. */
export async function guardianOf(
  request: APIRequestContext,
  ahmed: ApiAs,
  studentId: string,
  key: string,
  offset: number,
): Promise<Guardian> {
  const phone = `05${digits(offset).slice(1)}`;
  const email = uniqueEmail(key, 'parents.test');
  const { userId } = await ahmed.post<{ userId: string }>(`/api/v1/students/${studentId}/parents`, {
    parent: {
      email,
      phone,
      gender: 'Male',
      nationalId: `1${digits(offset + 1)}`,
      person: {
        firstNameAr: 'خالد',
        fatherNameAr: 'محمد',
        familyNameAr: `التقارير ${run}`,
        idType: 'NationalId',
      },
    },
    link: { relation: 'Father', hasAccess: true },
  });
  const { temporaryPassword } = await ahmed.post<{ temporaryPassword: string }>(
    `/api/v1/identity/users/${userId}/reset-password`,
    { sendLink: false },
  );
  await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, GUARDIAN_PASSWORD);
  return { email, phone };
}

export async function signInAsGuardian(page: Page, { phone }: Guardian): Promise<void> {
  await page.goto('/auth/sign-in');
  // In the language of the session.
  await page.getByRole('radio', { name: /^(Parents|أولياء الأمور)$/ }).click();
  await page.locator('#phone').fill(phone);
  await page.locator('#password').fill(GUARDIAN_PASSWORD);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
}

/** How many pixels of the page a phone would have to scroll sideways for. */
export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
