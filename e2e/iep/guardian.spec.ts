import { Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import { dayFromNow, expect, expectNoViolations, newSession, run, test } from '../support';
import { activate, cancelIep, startedDraft } from './iep-support';

const PHONE = { width: 360, height: 740 };
/** What is on when a new IEP is activated with the standard template. */
const DEFAULT_PARTS = [
  'GoalsAndObjectives',
  'Services',
  'Accommodations',
  'Progress',
  'Placement',
  'SupportServices',
  'TransitionPlan',
  'FamilyRole',
  'PresentLevel',
  'FamilyPriorities',
];
const guardianView = (page: Page) => page.locator('app-guardian-view-card');

/** The guardian's page of an IEP (masara_docs#87). Every name and number here is made up. */
test('a guardian reads the parts of the IEP that a Supervisor confirmed, and the page follows every change of them, also once the IEP is cancelled', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepGuardian', email: 'iep-guardian', discipline: 'IG', service: 'E2EIEGA' },
  );
  const father = await guardianOf(request, ahmed, studentId, 'iep-guardian-father', 91);
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const note = `Has asthma ${run}`;
  await head.send('put', `${iep}/medical-support/staff-note`, { text: note });
  const priorities = `To ask for water ${run}`;
  const views = `I like to draw ${run}`;
  const strength = `Makes eye contact ${run}`;
  await head.send('put', `${iep}/family-priorities`, { text: priorities });
  await head.send('put', `${iep}/student-views`, { text: views });
  const { presentLevel } = await head.get<{ presentLevel: { id: string; needs: object }[] }>(iep);
  await head.send('put', `${iep}/present-levels/${presentLevel[0].id}`, {
    strengths: { ar: strength, en: strength },
    needs: presentLevel[0].needs,
  });

  const guardian = await newSession(browser, 'ar');
  await guardian.setViewportSize(PHONE);
  await signInAsGuardian(guardian, father);
  const path = `/my-children/${studentId}/iep`;
  const main = guardian.getByRole('main');
  const goals = guardian.locator('app-my-iep-view .goals');

  // A Draft is being prepared, and the page says nothing of it.
  await guardian.goto(path);
  await expect(main).toContainText('لا توجد هنا خطة لقراءتها الآن');
  await expect(main).not.toContainText('مسودة');
  await expectNoViolations(guardian, "a guardian's page without an IEP");

  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    guardianSees: DEFAULT_PARTS,
  });
  const topic = `Seating ${run}`;
  await head.post(`${iep}/consultations`, {
    heldOn: dayFromNow(-1),
    participants: 'Mohamed',
    topic,
    outcome: null,
    notes: null,
  });

  // From the page of the child.
  await guardian.goto(`/my-children/${studentId}`);
  await guardian.getByRole('link', { name: 'فتح الخطة' }).click();
  await expect(guardian).toHaveURL(path);
  await expect(goals).toContainText('Counts to ten');
  await expect(goals).toContainText('لم يبدأ العمل عليه بعد');
  await expect(guardian.locator('app-my-iep-view .services')).toContainText('45');
  await expect(guardian.locator('app-my-iep-view .placement')).toContainText('غرفة المصادر');
  const child = guardian.locator('app-my-iep-view');
  await expect(child.locator('.present-level')).toContainText(strength);
  await expect(child.locator('.family-priorities')).toContainText(priorities);
  // Where the child is and what matters to the family come before the goals.
  await expect(child.locator('h2').nth(0)).toHaveText('مستوى طفلك الآن');
  await expect(child.locator('h2').nth(1)).toHaveText('ما يهم أسرتك أكثر من غيره');
  await expect(child.locator('h2').nth(2)).toHaveText('ما يتعلمه طفلك');
  // Neither the parts that are off, nor what is never shown, nor how the staff name what they choose.
  for (const text of [note, topic, views, 'صحة طفلك', 'التقدم', 'الاستشارة', 'المعلومات الطبية']) {
    await expect(main).not.toContainText(text);
  }
  await expect(main.getByRole('button')).toHaveCount(0);
  expect(await overflow(guardian)).toBe(0);
  await expectNoViolations(guardian, "a guardian's page of an IEP");

  // One part off and others on. Medical information is shown only after a question.
  await page.goto(`/iep/ieps/${iepId}`);
  const noteCard = (title: string) => page.locator('app-note-card').filter({ hasText: title });
  const staffNote = noteCard('Medical note: what staff need to know');
  await expect(noteCard("The family's priorities")).toContainText('The guardian reads them too.');
  await expect(noteCard("The student's own views")).not.toContainText('guardian');
  await expect(staffNote).not.toContainText('guardian');
  await guardianView(page).getByRole('button', { name: 'Edit' }).click();
  await expect(guardianView(page)).toContainText('Read the present level before you show it');
  await guardianView(page).getByRole('checkbox', { name: 'Placement' }).uncheck();
  await guardianView(page).getByRole('checkbox', { name: "The student's own views" }).check();
  await guardianView(page).getByRole('checkbox', { name: 'Medical information' }).check();
  await guardianView(page).getByRole('button', { name: 'Save' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('the names and doses of the medications');
  await expectNoViolations(page, 'question before medical information is shown');
  await question.getByRole('button', { name: 'Show it to the guardian' }).click();
  await expect(guardianView(page).getByRole('checkbox')).toHaveCount(0);
  await expect(staffNote).toContainText('The guardian reads it too');
  await expect(noteCard("The student's own views")).toContainText('The guardian reads them too.');
  await guardian.reload();
  await expect(child.locator('.medical')).toContainText(note);
  await expect(child.locator('.student-views')).toContainText(views);
  await expect(goals).toContainText('Counts to ten');
  await expect(guardian.locator('app-my-iep-view .placement')).toHaveCount(0);

  // Cancelled, it is gone, and the page does not say that there was one.
  await cancelIep(head, iepId);
  await guardian.reload();
  await expect(main).toContainText('لا توجد هنا خطة لقراءتها الآن');
  await expect(main).not.toContainText('أُلغيت');
  await expect(goals).toHaveCount(0);

  await page.reload();
  await expect(guardianView(page)).toContainText('The guardian does not see this cancelled IEP.');
  await guardianView(page).getByRole('button', { name: 'Show it to the guardian' }).click();
  await expect(question).toContainText('Medical information');
  await question.getByRole('button', { name: 'Show it to the guardian' }).click();
  await expect(guardianView(page)).toContainText('The guardian sees this IEP, marked as cancelled');
  await expectNoViolations(page, 'Cancelled IEP that the guardian sees');

  await guardian.reload();
  await expect(guardian.locator('app-my-iep-view .standing')).toContainText('أُلغيت هذه الخطة');
  await expect(goals).toContainText('Counts to ten');
  await expectNoViolations(guardian, "a guardian's page of a Cancelled IEP");

  await guardianView(page).getByRole('button', { name: 'Hide it from the guardian' }).click();
  await expect(guardianView(page)).toContainText('The guardian does not see this cancelled IEP.');
  await guardian.reload();
  await expect(goals).toHaveCount(0);

  await guardian.context().close();
  await theirs.context().close();
});

test('a Supervisor prints an IEP with its 20 weeks and without the medications and the consultation, and the print is in the log once', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepPrint', email: 'iep-print', discipline: 'IP', service: 'E2EIEPA' },
  );
  const medications = `Inhaler ${run}`;
  await head.send('put', `/api/v1/iep/ieps/${iepId}/medical-support/medications`, {
    text: medications,
  });
  // Ten weeks from today: some of the 20 weeks come after the end.
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: dayFromNow(70),
  });
  // A printed copy can reach the guardians, who are never shown it.
  const topic = `Seating ${run}`;
  await head.post(`/api/v1/iep/ieps/${iepId}/consultations`, {
    heldOn: dayFromNow(-1),
    participants: 'Mohamed',
    topic,
    outcome: null,
    notes: null,
  });

  let asked = 0;
  page.on('request', (r) => {
    if (r.url().endsWith(`/ieps/${iepId}/print`) && r.url().includes('/api/')) asked++;
  });
  await page.addInitScript(() => {
    const counted = window as unknown as { printed: number };
    counted.printed = 0;
    window.print = () => void counted.printed++;
  });
  const printed = () => page.evaluate(() => (window as unknown as { printed: number }).printed);

  await page.goto(`/iep/ieps/${iepId}`);
  await expect(page.locator('app-iep-plan')).toContainText(medications);
  await page.getByRole('link', { name: 'Print', exact: true }).click();
  await expect(page.getByRole('main')).toContainText('logged with your name');
  expect(asked).toBe(0);
  await expectNoViolations(page, 'before an IEP is printed');

  await page.getByRole('button', { name: 'Prepare the pages' }).click();
  const sheet = page.locator('app-printed-iep');
  await expect(sheet.locator('.head')).toContainText('IepPrint');
  await expect(sheet).toContainText('Counts to ten');
  await expect(sheet).not.toContainText(medications);
  await expect(sheet).not.toContainText(topic);
  await expect(sheet).not.toContainText('Consultation');
  await expectNoViolations(page, 'the printed IEP on the screen');

  const calendar = sheet.locator('app-iep-calendar');
  await expect(calendar.getByRole('table')).toHaveCount(1);
  await expect(calendar.locator('thead .week')).toHaveCount(20);
  const marks = calendar
    .locator('tbody tr')
    .filter({ hasText: 'Counts to ten' })
    .locator('td[data-mark]');
  await expect(marks).toHaveCount(20);
  // The first week can have no school left. The last day is in week 11 at the latest, and a sign says so without colour.
  await expect(marks.nth(19)).toHaveAttribute('data-mark', 'afterEnd');
  await expect(marks.nth(19)).toContainText('×');
  await expect(marks.nth(12)).toHaveAttribute('data-mark', 'afterEnd');
  await expect(marks.nth(7)).not.toHaveAttribute('data-mark', 'afterEnd');

  await page.emulateMedia({ media: 'print' });
  await expect(sheet.locator('.head')).toBeVisible();
  await expect(page.locator('app-sidebar')).toBeHidden();
  await expect(page.locator('app-header')).toBeHidden();
  await expect(page.locator('app-page-header')).toBeHidden();
  await page.emulateMedia({ media: null });

  const print = page.getByRole('button', { name: 'Print', exact: true });
  await print.click();
  await print.click();
  expect(await printed()).toBe(2);
  expect(asked).toBe(1);

  await page.getByRole('link', { name: 'Back to the IEP' }).click();
  await page.getByRole('button', { name: 'Who printed it' }).click();
  const log = page.getByRole('dialog');
  await expect(log.getByRole('listitem')).toHaveCount(1);
  await expect(log).toContainText('Head Supervisor');
  await expectNoViolations(page, 'who printed the IEP');

  await theirs.context().close();
});
