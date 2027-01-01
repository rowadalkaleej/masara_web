import { guardianOf, overflow, signInAsGuardian } from './diagnosis/guardian-support';
import { newPhone } from './iep/session-support';
import {
  AHMED,
  ApiAs,
  HESSA,
  applicant,
  expect,
  expectNoViolations,
  run,
  signIn,
  test,
  searchIn,
} from './support';

const TITLE = `Visit ${run}`;
const MESSAGE = `Can you come on Sunday? ${run}`;
const FILE = {
  name: 'plan.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n%%EOF\n', 'latin1'),
};

/**
 * Hessa, a Supervisor in Riyadh, writes to the father of a student first: from the student's file on her computer, and to nobody when
 * the student has no guardian yet, which the search of the Branch inbox tells her. The father reads it on a phone in Arabic. Every name
 * is made up.
 */
test('a Supervisor starts a conversation, and a guardian reads and answers it', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'NewConversation');
  await signIn(page, HESSA);
  const main = page.getByRole('main');

  await test.step('nobody can be written to while the student has no guardian', async () => {
    await page.goto('/conversations/inbox');
    await main.getByRole('link', { name: 'New conversation', exact: true }).click();
    await expect(page).toHaveURL('/conversations/new');
    await searchIn(page.locator('#request-student'), `NewConversation ${run}`);
    await page
      .getByRole('option')
      .filter({ hasText: `NewConversation ${run}` })
      .click();
    await expect(page.getByRole('alert')).toContainText('No guardian of this student can sign in');
    await expect(page.getByLabel('Your message')).toHaveCount(0);
    await expectNoViolations(page, 'new conversation that cannot be started');
  });

  const father = await guardianOf(request, ahmed, studentId, 'new-conversation-father', 275);

  await test.step('the Supervisor writes from the student file, with a file', async () => {
    await page.goto(`/students/${studentId}`);
    await main.getByRole('link', { name: 'New conversation' }).click();
    await expect(page).toHaveURL(`/conversations/new?studentId=${studentId}`);
    await expect(main).toContainText(`NewConversation ${run}`);
    await page.getByLabel('Short title').fill(TITLE);
    await page.getByLabel('Your message').fill(MESSAGE);
    await page.locator('app-attachment-picker input[type=file]').setInputFiles(FILE);
    await expect(main).toContainText(FILE.name);
    await expectNoViolations(page, 'new conversation');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page).toHaveURL(/\/conversations\/[0-9a-f-]{36}$/);
    await expect(page.locator('app-conversation-status')).toHaveText('Waiting for the guardian');
  });

  await test.step('the guardian reads it on a phone, and answers', async () => {
    const guardian = await newPhone(browser, 'ar');
    await signInAsGuardian(guardian, father);
    await guardian.goto(new URL(page.url()).pathname);
    await expect(guardian.locator('app-conversation-message')).toContainText(MESSAGE);
    await expect(guardian.getByRole('main')).toContainText(FILE.name);
    await expect(guardian.locator('app-conversation-status')).toHaveText('بانتظار ردك');
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, 'conversation that a Supervisor started, for a guardian');
    await guardian.locator('#reply').fill(`نعم ${run}`);
    await guardian.getByRole('button', { name: 'إرسال', exact: true }).tap();
    await expect(page.getByRole('main')).toContainText(`نعم ${run}`);
    await expect(page.locator('app-conversation-status')).toHaveText('Waiting for a Supervisor');
    await guardian.context().close();
  });
});
