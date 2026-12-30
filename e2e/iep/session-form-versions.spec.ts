import { MOHAMED, choose, dayFromNow, expect, expectNoViolations, signIn, test } from '../support';
import {
  activate,
  makeLinked,
  publishForm,
  sessionPaths,
  startedDraft,
  writeWithResponsible,
} from './iep-support';
import { newPhone, press, running } from './session-support';

const ASKED = 'Slept well?';
const ADDED = 'Is it loud?';

/**
 * A change of a session form that an Active IEP has. A new Head Supervisor changes and publishes it, and Mohamed, a Specialist in
 * Riyadh, is asked its questions on a phone.
 */
test('a question that is published for new IEPs only reaches a running session once the version is applied', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(480_000);
  const { head, theirs, iepId, service, category, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'FormVersions', email: 'iep-form-versions', discipline: 'FV', service: 'E2EIEFV' },
  );
  await theirs.context().close();
  const { items } = await head.get<{ items: { id: string }[] }>(
    '/api/v1/catalog/disciplines?status=active&page=1&pageSize=1',
  );
  const form = await makeLinked(head, '/api/v1/catalog/session-forms', 'E2EIEVF', category.id, {
    discipline: items[0].id,
    questions: [
      { text: { ar: 'هل نام جيدًا؟', en: ASKED }, timing: 'BeforeSession', required: true },
    ],
  });
  await publishForm(head, form.id);
  await head.post(`/api/v1/iep/ieps/${iepId}/session-forms`, { sessionFormId: form.id });
  await writeWithResponsible(head, iepId, 'Points to a picture', specialistId);
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: dayFromNow(62),
  });
  const [session] = await sessionPaths(head, iepId);
  const teacher = await newPhone(browser);
  await signIn(teacher, MOHAMED);
  await teacher.goto(session);
  await press(teacher, 'Start now');
  await expect(running(teacher)).toBeFocused();
  await expect(teacher.getByLabel(ASKED)).toBeVisible();

  const state = page.locator('app-session-form-state');
  const dialog = page.getByRole('dialog');

  await test.step('a saved question is a Draft that nobody is asked', async () => {
    await page.goto(`/catalog/session-forms/${form.id}`);
    await expect(state).toContainText('version 1');
    await page.getByRole('link', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Add question' }).click();
    await page.locator('#attr-questions-1-ar').fill('هل المكان صاخب؟');
    await page.locator('#attr-questions-1-en').fill(ADDED);
    await choose(page.locator('#attr-questions-1-timing'), 'Before the session');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(state).toContainText('Changes not published');
    await page.getByRole('tab', { name: 'Questions and attachments' }).click();
    await expect(page.locator('.draft')).toContainText(ADDED);
    await expect(page.locator('.published')).not.toContainText(ADDED);
    await expectNoViolations(page, 'session form with a Draft beside its published version');
  });

  await test.step('published for new IEPs only, it does not reach the running session', async () => {
    await state.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(dialog).toContainText('Active IEPs that have this form: 1');
    const publish = dialog.getByRole('button', { name: 'Publish', exact: true });
    await publish.click();
    await expect(dialog).toContainText('This field is required.');
    await expectNoViolations(page, 'who gets a new version of a session form');
    await dialog.getByRole('radio', { name: /^New IEPs only/ }).check();
    await publish.click();
    await expect(state).toContainText('Version 2 is for new IEPs only');

    await teacher.reload();
    await expect(teacher.getByLabel(ASKED)).toBeVisible();
    await expect(teacher.getByText(ADDED)).toHaveCount(0);
  });

  await test.step('applied to the Active IEPs, the teacher is asked', async () => {
    await state.getByRole('button', { name: 'Apply to Active IEPs' }).click();
    await expect(dialog).toContainText('This goes one way only');
    await dialog.getByRole('button', { name: 'Apply to Active IEPs' }).click();
    await expect(state).not.toContainText('for new IEPs only');
    await expect(state.getByRole('button')).toHaveCount(0);

    await teacher.reload();
    await expect(teacher.getByLabel(ADDED)).toBeVisible();
  });

  // Mohamed is in other specs too, and a session that runs takes the place of his home page and of his lists.
  await press(teacher, 'Undo start');
  await expect(running(teacher)).toHaveCount(0);
  await teacher.context().close();
});
