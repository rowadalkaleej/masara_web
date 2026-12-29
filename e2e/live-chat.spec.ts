import { Page } from '@playwright/test';
import { GUARDIAN_PASSWORD, guardianOf, signInAsGuardian } from './diagnosis/guardian-support';
import {
  AHMED,
  ApiAs,
  HESSA,
  applicant,
  expect,
  expectNoViolations,
  newSession,
  openLive,
  run,
  signIn,
  test,
} from './support';

const QUESTION = `How was the first day? ${run}`;
const ANSWER = `Very well, and a new friend ${run}`;
const THANKS = `Good to hear ${run}`;

/** A page that is loaded again loses this mark. */
const markPage = (page: Page) => page.evaluate(() => void (document.body.dataset['stays'] = 'yes'));
const isSamePage = (page: Page) => page.evaluate(() => document.body.dataset['stays'] === 'yes');

/**
 * The live connection of a conversation, between two browsers. Hessa is a Supervisor of Riyadh, and the father of a student there asks a
 * question. Every name is made up.
 */
test('a guardian and a Supervisor see each other write and what was written without a refresh, and only the Supervisor sees who is online, was last seen and read a message', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'LiveChat');
  const father = await guardianOf(request, ahmed, studentId, 'live-chat-father', 151);
  const asFather = await ApiAs.signIn(request, father.email, GUARDIAN_PASSWORD);
  const { id } = await asFather.post<{ id: string }>('/api/v1/conversations/questions', {
    ...{ studentId, title: `Live chat ${run}`, message: QUESTION },
  });

  const presence = page.locator('app-presence-list');
  const typing = (of: Page) => of.locator('app-typing-line');
  const message = (of: Page, text: string) =>
    of.locator('app-conversation-message').filter({ hasText: text });
  const write = (of: Page, text: string) => of.locator('#reply').pressSequentially(text);
  const send = (of: Page) => of.getByRole('button', { name: 'Send', exact: true }).click();

  await signIn(page, HESSA);
  await openLive(page, `/conversations/${id}`);
  await expect(message(page, QUESTION)).toBeVisible();
  await expect(presence).toBeVisible();
  await expect(presence).not.toContainText('Online now');
  await markPage(page);

  const guardian = await newSession(browser);
  await test.step('the guardian is online on any page', async () => {
    await signInAsGuardian(guardian, father);
    await expect(presence).toContainText('Online now');
    await openLive(guardian, `/conversations/${id}`);
    await expect(message(guardian, QUESTION)).toBeVisible();
    await markPage(guardian);
  });

  await test.step('the Supervisor writes, and the guardian sees it', async () => {
    await write(page, ANSWER);
    await expect(typing(guardian)).toHaveText('The Supervisor is typing');
    await expect(message(guardian, ANSWER)).toHaveCount(0);
    await send(page);
    await expect(message(guardian, ANSWER)).toBeVisible();
    await expect(typing(guardian)).toHaveText('');
  });

  await test.step('the Supervisor sees that it was read', async () => {
    await message(guardian, ANSWER).scrollIntoViewIfNeeded();
    await expect(message(page, ANSWER)).toContainText('Read by');
    await expectNoViolations(page, 'conversation with a guardian who is online');
  });

  await test.step('the guardian writes, and the Supervisor sees it', async () => {
    await write(guardian, THANKS);
    await expect(typing(page)).toContainText('Typing:');
    await expect(message(page, THANKS)).toHaveCount(0);
    await send(guardian);
    await expect(message(page, THANKS)).toBeVisible();
    await expect(typing(page)).toHaveText('');
  });

  await test.step('the guardian sees nothing of who is online and who read', async () => {
    // The Supervisor has it on the screen, and is online.
    await message(page, THANKS).scrollIntoViewIfNeeded();
    expect(await isSamePage(guardian)).toBe(true);
    await guardian.reload();
    await expect(message(guardian, THANKS)).toBeVisible();
    await expect(guardian.locator('app-presence-list')).toHaveCount(0);
    for (const text of ['Read by', 'Online now', 'Last seen', 'Not seen yet']) {
      await expect(guardian.getByRole('main')).not.toContainText(text);
    }
    await expectNoViolations(guardian, 'conversation of a guardian');
  });

  await test.step('the guardian leaves, and was last seen', async () => {
    await guardian.context().close();
    // For half a minute it could be a connection that comes back.
    await expect(presence).toContainText('Last seen', { timeout: 60_000 });
    await expect(presence).not.toContainText('Online now');
  });
  expect(await isSamePage(page)).toBe(true);
});
