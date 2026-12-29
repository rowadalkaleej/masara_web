import { Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import {
  MOHAMED,
  dayFromNow,
  expect,
  expectNoViolations,
  run,
  signIn,
  test,
  uniqueEmail,
} from '../support';
import {
  activate,
  makeLinked,
  publishForm,
  sessionPaths,
  startedDraft,
  writeWithResponsible,
} from './iep-support';
import { card, newPhone, press, running } from './session-support';

const ASKS = `Asks for juice ${run}`;
const PASSWORD = 'Files#2026-pass';
/** As a phone names what its own camera recorded, with the first bytes of such a film. */
const FILM = {
  name: 'IMG_0042.MOV',
  mimeType: 'video/quicktime',
  buffer: Buffer.from('\0\0\0\u0014ftypqt  ', 'latin1'),
};

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const sheet = (page: Page) => page.getByRole('dialog');
const files = (page: Page) => page.locator('app-session-files');

/**
 * The questions of a session form and the files of a session, on phones. Mohamed, a Specialist in Riyadh, records the session, and a new
 * Head Supervisor decides. Every name is made up.
 */
test('a teacher answers a session form and uploads a film from a phone, and a guardian gets it once a Supervisor shows it', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(480_000);
  const { ahmed, head, theirs, studentId, iepId, service, category, specialistId } =
    await startedDraft(
      { page, request, browser },
      { about: 'SessionFiles', email: 'iep-files', discipline: 'IL', service: 'E2EIELA' },
    );
  await theirs.context().close();
  const { items } = await head.get<{ items: { id: string }[] }>(
    '/api/v1/catalog/disciplines?status=active&page=1&pageSize=1',
  );
  const form = await makeLinked(head, '/api/v1/catalog/session-forms', 'E2EIELF', category.id, {
    discipline: items[0].id,
    questions: [
      { text: { ar: 'هل نام جيدًا؟', en: 'Slept well?' }, timing: 'BeforeSession', required: true },
    ],
    requiredAttachments: [{ fileKind: 'Video' }],
  });
  await publishForm(head, form.id);
  await head.post(`/api/v1/iep/ieps/${iepId}/session-forms`, { sessionFormId: form.id });
  await writeWithResponsible(head, iepId, ASKS, specialistId);
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: dayFromNow(62),
    guardianSees: ['SessionDetailsAndNotes'],
  });
  const supervisorEmail = uniqueEmail('iep-files-phone');
  await ahmed.createHeadSupervisor(supervisorEmail, PASSWORD);
  const father = await guardianOf(request, ahmed, studentId, 'iep-files-father', 111);

  const [session] = await sessionPaths(head, iepId);
  const teacher = await newPhone(browser);
  await signIn(teacher, MOHAMED);
  const supervisor = await newPhone(browser);
  await signIn(supervisor, supervisorEmail, PASSWORD);

  await test.step('the form does not hold the start back, and the question stands on top', async () => {
    await teacher.goto(session);
    await expect(teacher.getByText('Slept well?')).toBeVisible();
    await press(teacher, 'Start now');
    await expect(running(teacher)).toBeFocused();
    const top = teacher.locator('app-questions-before.top');
    await top.getByLabel('Slept well?').fill('Yes');
    await press(card(teacher, ASKS), '7');
    await expect(top).toHaveText('');
    await expectNoViolations(teacher, 'board with the questions and the files of a session');
  });

  await test.step('a missing film leaves the signed session incomplete', async () => {
    await press(teacher, 'Finish session');
    await press(sheet(teacher), 'Sign');
    await expect(sheet(teacher).locator('.missing')).toContainText('Video');
    await press(sheet(teacher), 'Sign and finish later');
    await expect(heading(teacher, 'Incomplete session')).toBeFocused();
  });

  await test.step('the film is chosen from the phone, and "Save and complete" ends it', async () => {
    const chooser = teacher.waitForEvent('filechooser');
    await press(files(teacher).getByRole('group', { name: 'Add a file' }), 'Video');
    await (await chooser).setFiles(FILM);
    await expect(files(teacher).getByRole('status')).toContainText('was added to the session');
    await expect(files(teacher)).toContainText('Added after signing');
    expect(await overflow(teacher)).toBe(0);
    await expect(heading(teacher, 'Incomplete session')).toBeVisible();
    await press(teacher, 'Complete what is missing');
    await press(sheet(teacher), 'Save and complete');
    await expect(heading(teacher, 'The session is complete')).toBeFocused();
  });

  const guardian = await newPhone(browser, 'ar');
  await signInAsGuardian(guardian, father);
  const seen = guardian.locator('app-my-iep-sessions .sessions');

  await test.step('the guardian sees the film once a Supervisor shows it', async () => {
    await guardian.goto(`/my-children/${studentId}/iep`);
    await expect(seen).toBeVisible();
    await expect(seen).not.toContainText(FILM.name);

    await supervisor.goto(session);
    await press(files(supervisor), /^Show to the guardian/);
    await expect(files(supervisor)).toContainText('Shown to the guardian');
    await expectNoViolations(supervisor, 'files of a session for a Supervisor');

    await guardian.reload();
    const download = guardian.waitForEvent('download');
    await press(seen, new RegExp(FILM.name));
    expect((await download).suggestedFilename()).toBe(FILM.name);
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, "files on a guardian's page in Arabic");
  });

  await test.step('a proposal to remove it waits, and only a Supervisor still opens it once it is accepted', async () => {
    await teacher.reload();
    await press(files(teacher), /^Propose to remove it/);
    await files(teacher).getByLabel('Why should this file go?').fill(`Another child ${run}`);
    await press(files(teacher).locator('.form'), 'Propose to remove it');
    await expect(files(teacher)).toContainText('It stays until a Supervisor decides.');

    await supervisor.reload();
    await expect(files(supervisor)).toContainText(`Another child ${run}`);
    await press(files(supervisor), 'Accept and remove the file');
    await expect(sheet(supervisor)).toContainText('Remove this file from the session?');
    await press(sheet(supervisor), 'Accept and remove the file');
    await expect(files(supervisor)).toContainText('This session has no files.');
    const removed = (of: Page) => files(of).locator('app-past-removals');
    await removed(supervisor).getByText('Earlier removals: 1').tap();
    const kept = supervisor.waitForEvent('download');
    await press(removed(supervisor), new RegExp(`^Download ${FILM.name}`));
    expect((await kept).suggestedFilename()).toBe(FILM.name);
    await expectNoViolations(supervisor, 'removed file of a session for a Supervisor');
    await teacher.reload();
    await removed(teacher).getByText('Earlier removals: 1').tap();
    await expect(removed(teacher)).toContainText(`Another child ${run}`);
    await expect(removed(teacher)).not.toContainText(FILM.name);
    await guardian.reload();
    await expect(seen).toBeVisible();
    await expect(seen).not.toContainText(FILM.name);
  });

  for (const one of [teacher, supervisor, guardian]) await one.context().close();
});
