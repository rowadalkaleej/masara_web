import { Page } from '@playwright/test';
import { discipline, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  HESSA,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from '../support';
import { activate, approveEligible, draftOf, enrolInClass, makeLinked } from './iep-support';

const PASSWORD = 'ClassView#2026-pass';

/** Opens the newest notification with this title. The API sends it a moment after what it is about. */
async function openNotification(page: Page, title: string) {
  const item = page.locator('button.item').filter({ hasText: title }).first();
  await expect(async () => {
    await page.goto('/notifications');
    await expect(item).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 60_000 });
  await item.click();
}

/**
 * The accommodations in class and a move to another branch (masara_docs#86). A new Head Supervisor activates the IEP. Mohamed,
 * a Specialist in Riyadh, is on the care team and gives the only session service. A new class teacher of the student's group is
 * not on it. Hessa is the Supervisor of Riyadh, and a new one works in Jeddah, where the student moves to. Ahmed, the
 * Organization Administrator, registers and moves the student. Every name and number here is made up.
 */
test('the teacher of the group sees what is new in the accommodations and nothing else of the IEP, which then follows the student to another branch', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'IepClass');
  const head = await asHeadSupervisor(page, request, 'iep-class');
  const { picked, rating, category } = await discipline(head, studentId, 'IK');
  const service = await makeLinked(head, '/api/v1/catalog/services', 'E2EIEKA', category.id, {
    mode: 'Individual',
    sessionMinutes: 45,
    sessionsPerWeek: 2,
  });
  const time = await makeLinked(head, '/api/v1/catalog/accommodations', 'E2EIEKB', category.id, {
    type: 'Tests',
  });

  const mohamed = await newSession(browser);
  await signIn(mohamed, MOHAMED);
  await switchBranch(mohamed, /Riyadh Branch/);
  await startDiagnosis(page, mohamed, studentId);
  await approveEligible(page, mohamed, {
    discipline: picked.nameEn,
    item: rating.nameEn,
    category: category.nameEn,
  });
  const iepId = await draftOf(head, studentId);
  const iep = `/api/v1/iep/ieps/${iepId}`;
  await head.post(`${iep}/start`, null);
  const group = await enrolInClass(request, ahmed, studentId, {
    email: 'iep-class-teacher',
    password: PASSWORD,
    code: 'E2EIEK',
  });

  const { careTeam } = await head.get<{ careTeam: { user: { id: string } }[] }>(iep);
  const added = await head.post<{ accommodations: { items: { id: string }[] } }>(
    `${iep}/accommodations`,
    { accommodationId: time.id, forAllSubjects: true, note: 'Ten minutes more' },
  );
  await activate(head, iepId, { providerId: careTeam[0].user.id, serviceId: service.id });

  // The home page has the line. The list behind it says what is new.
  const teacher = await newSession(browser);
  await signIn(teacher, group.teacherEmail, PASSWORD);
  await expect(teacher).toHaveURL(/\/home$/);
  const line = teacher.locator('app-class-accommodations-line');
  await expect(line).toContainText('1 student in your groups has accommodations');
  await expect(line).toContainText('New or changed');
  await expectNoViolations(teacher, 'home page with accommodations in class');
  const shown = teacher.locator('.accommodation').filter({ hasText: time.nameEn });
  const mark = shown.locator('app-tag');
  const seen = () =>
    teacher.waitForResponse((r) => r.url().endsWith('/accommodations/mine/seen') && r.ok());
  let looked = seen();
  await line.getByRole('link').click();
  await expect(teacher).toHaveURL(/\/iep\/accommodations$/);
  await expect(shown).toContainText('All subjects');
  await expect(shown).toContainText('Ten minutes more');
  await expect(mark).toHaveText('New');
  await expectNoViolations(teacher, 'accommodations in class');
  await looked;
  await expect(mark).toHaveText('New');

  // Later nothing is new.
  await teacher.goto('/home');
  await expect(line).toContainText('1 student in your groups has accommodations');
  await expect(line).not.toContainText('New or changed');
  await line.getByRole('link').click();
  await expect(shown).toBeVisible();
  await expect(mark).toHaveCount(0);

  // The Supervisor changes it, and the teacher is told.
  await head.send('put', `${iep}/accommodations/${added.accommodations.items[0].id}`, {
    forAllSubjects: false,
    subjectIds: [group.subject.id],
    note: 'Twenty minutes more',
  });
  await teacher.goto('/home');
  await expect(line).toContainText('New or changed');
  looked = seen();
  await openNotification(teacher, 'Accommodations of a student in your group');
  await expect(teacher).toHaveURL(new RegExp(`/iep/students/${studentId}/accommodations$`));
  await expect(mark).toHaveText('Changed');
  await expect(shown).toContainText(group.subject.nameEn);
  await expect(shown).toContainText('Twenty minutes more');
  const size = teacher.viewportSize()!;
  await teacher.setViewportSize({ width: 390, height: 844 });
  await expectNoViolations(teacher, 'accommodations of one student on a phone');
  await teacher.setViewportSize(size);
  await looked;
  await teacher.reload();
  await expect(shown).toBeVisible();
  await expect(mark).toHaveCount(0);

  // Nothing else of the IEP is for them.
  await teacher.goto(`/iep/students/${studentId}`);
  await expect(teacher.getByRole('alert')).toContainText('This student was not found');
  await teacher.goto(`/iep/ieps/${iepId}`);
  await expect(teacher.getByRole('alert')).toContainText('This IEP was not found');
  await expect(teacher.locator('app-iep-plan')).toHaveCount(0);

  // The student moves to Jeddah. The Supervisor there is told, and sees whom to replace.
  const hessa = await newSession(browser);
  await signIn(hessa, HESSA);
  await hessa.goto(`/iep/ieps/${iepId}`);
  await expect(hessa.locator('app-iep-plan')).toBeVisible();
  const email = uniqueEmail('iep-class-supervisor');
  const jeddah = await ahmed.branchId('JED');
  const { temporaryPassword } = await ahmed.createUser(`Supervisor Class ${run}`, email, [
    { roleId: await ahmed.roleId('branch_special_education_supervisor'), branchId: jeddah },
  ]);
  await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, PASSWORD);
  await group.moveTo(jeddah);

  const supervisor = await newSession(browser);
  await signIn(supervisor, email, PASSWORD);
  await openNotification(supervisor, 'An IEP moved to your branch');
  await expect(supervisor).toHaveURL(new RegExp(`/iep/ieps/${iepId}$`));
  await expect(supervisor.locator('.facts app-iep-status')).toHaveText('Active');
  const session = supervisor.locator('app-session-service-item');
  await expect(session).toContainText("Does not work in the student's branch");
  await expect(session.getByRole('button', { name: 'Change the provider' })).toBeVisible();
  await expectNoViolations(supervisor, 'IEP after a move, with a provider without access');

  // Those of the old branch are refused.
  for (const old of [hessa, mohamed]) {
    await old.goto(`/iep/ieps/${iepId}`);
    await expect(old.getByRole('alert')).toContainText('This IEP was not found');
    await expect(old.locator('app-iep-plan')).toHaveCount(0);
  }
  await teacher.goto(`/iep/students/${studentId}/accommodations`);
  await expect(teacher.getByRole('alert')).toContainText('This student was not found');
  await teacher.goto('/home');
  await expect(teacher.locator('form.search')).toBeVisible();
  await expect(line).toHaveCount(0);

  for (const one of [teacher, hessa, mohamed, supervisor]) await one.context().close();
});
