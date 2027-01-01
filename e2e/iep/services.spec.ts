import { discipline, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  choose,
  expect,
  expectNoViolations,
  newSession,
  openedDialog,
  run,
  searchIn,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from '../support';
import { approveEligible, draftOf, make, makeLinked } from './iep-support';

const PASSWORD = 'Services#2026-pass';
const MEDICATION = 'Ventolin, 2 puffs';

/**
 * The services of a Draft IEP (masara_docs#80). A new Head Supervisor, who may act for a student of any branch, adds them.
 * Mohamed, a Specialist in Riyadh, is on the care team, is responsible for the objective and suggests a support service. A new
 * teacher of Riyadh joins the care team. Ahmed, the Organization Administrator, registers the student and the teacher. Every
 * name and number here is made up.
 */
test('a Supervisor adds services from the ticklist, changes a provider and names who takes over, removes a service, and decides on a suggestion; only the specialist reads the medications', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'IepServices');
  const head = await asHeadSupervisor(page, request, 'iep-services');

  const { picked, rating, category } = await discipline(head, studentId, 'IV');
  const domains = await head.get<{ id: string; code: string }[]>('/api/v1/catalog/domains/lookup');
  const goal = await make(head, '/api/v1/catalog/goals', 'E2EIESG', {
    parentId: domains.find((d) => d.code !== 'ACD')!.id,
  });
  // The only one linked to the skill item, so the Draft has it, and Mohamed is responsible for it.
  const objective = await make(head, '/api/v1/catalog/objectives', 'E2EIESO', {
    parentId: goal.id,
    attributes: {
      condition: { ar: 'في الفصل', en: 'In class' },
      criterion: { ar: '8 من 10', en: '8 of 10' },
    },
    links: { skillItems: [rating.id] },
  });
  const service = (prefix: string, attributes: object) =>
    makeLinked(head, '/api/v1/catalog/services', prefix, category.id, attributes);
  const speech = await service('E2EIESA', { mode: 'Both', sessionMinutes: 45, sessionsPerWeek: 2 });
  const room = await service('E2EIESB', { mode: 'Group', sessionMinutes: 30, sessionsPerWeek: 5 });
  const social = await service('E2EIESC', { mode: 'Individual' });

  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  await approveEligible(page, theirs, {
    discipline: picked.nameEn,
    item: rating.nameEn,
    category: category.nameEn,
  });
  const iepPath = `/iep/ieps/${await draftOf(head, studentId)}`;

  const teacherName = `Teacher Services ${run}`;
  const email = uniqueEmail('iep-services-teacher');
  const teacher = await ahmed.createUser(teacherName, email, [
    { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('RUH') },
  ]);
  await ApiAs.replaceTemporaryPassword(request, email, teacher.temporaryPassword, PASSWORD);
  await head.post(`/api/v1/diagnosis/students/${studentId}/care-team`, { userId: teacher.id });

  await page.goto(iepPath);
  await page.getByRole('button', { name: 'Start the IEP' }).click();
  const plan = page.locator('app-iep-plan');
  await expect(plan).toBeVisible();
  const sessions = plan.locator('app-session-service-item');
  await expect(sessions).toHaveCount(0);
  // Mohamed is responsible for an objective and gives no service yet.
  await expect(plan.locator('.session .alert-warning')).toContainText('Mohamed');

  // Two are ticked together, and filled in one after the other from the defaults of the catalog.
  await page.getByRole('button', { name: 'Add services' }).click();
  const dialog = page.getByRole('dialog');
  const offered = (name: string) => dialog.locator('.offered').filter({ hasText: name });
  await expect(offered(speech.nameEn)).toContainText('Linked to a diagnosis');
  for (const { nameEn } of [speech, room]) {
    await offered(nameEn).getByRole('checkbox').check();
    await offered(nameEn).getByRole('radio', { name: 'Session service' }).check();
  }
  await expectNoViolations(page, 'ticklist of services');
  await dialog.getByRole('button', { name: 'Fill them in' }).click();
  await expect(dialog.getByRole('heading', { level: 3 })).toContainText(speech.nameEn);
  await expect(dialog.getByLabel('Sessions per week')).toHaveValue('2');
  await expect(dialog.getByLabel('Session length (minutes)')).toHaveValue('45');
  await choose(dialog.locator('#provider-new'), /Mohamed/);
  await choose(dialog.locator('#mode-new'), 'Individual', { exact: true });
  await expectNoViolations(page, 'form of a new session service');
  await dialog.getByRole('button', { name: 'Add the service' }).click();
  await expect(dialog.getByRole('heading', { level: 3 })).toContainText(room.nameEn);
  await expect(dialog.getByLabel('Sessions per week')).toHaveValue('5');
  await choose(dialog.locator('#provider-new'), teacherName);
  await dialog.getByRole('button', { name: 'Add the service' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(sessions).toHaveCount(2);
  await expect(plan.locator('.session .alert-warning')).toHaveCount(0);

  // Another provider is saved at once, and then the page asks who takes over the objective.
  const speechItem = sessions.filter({ hasText: speech.nameEn });
  await speechItem.getByRole('button', { name: 'Change the provider' }).click();
  await choose(speechItem.getByRole('combobox', { name: 'Provider' }), teacherName);
  await speechItem.getByRole('button', { name: 'Save the provider' }).click();
  const question = speechItem.getByRole('group', { name: /^Who takes over the objectives of/ });
  await expect(question).toContainText(objective.nameEn);
  await expect(speechItem.locator('dd').first()).toContainText(teacherName);
  await expectNoViolations(page, 'question who takes over the objectives');
  await choose(question.getByRole('combobox'), teacherName);
  await speechItem.getByRole('button', { name: 'Save who takes over' }).click();
  await expect(question).toHaveCount(0);
  await expect(
    plan.locator('app-objective-item').filter({ hasText: objective.nameEn }),
  ).toContainText(teacherName);

  // The other one was added by mistake. It asks first, and then the title of the part has the focus.
  const roomItem = sessions.filter({ hasText: room.nameEn });
  await roomItem.getByRole('button', { name: 'Remove' }).click();
  await expect(dialog).toContainText(room.nameEn);
  await expectNoViolations(page, 'question before a service is removed');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(sessions).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Session services' })).toBeFocused();
  await expect(plan.locator('app-history-card')).toContainText('Session service removed');

  // The two medical texts.
  const note = (title: RegExp, on = page) =>
    on.locator('app-note-card').filter({ has: on.getByRole('heading', { name: title }) });
  const write = async (title: RegExp, field: string, text: string) => {
    await note(title).getByRole('button', { name: 'Edit' }).click();
    await page.locator(field).fill(text);
    await note(title).getByRole('button', { name: 'Save' }).click();
    await expect(note(title).locator('.text')).toHaveText(text);
  };
  await write(/^Medical note/, '#staff-note', 'Has an inhaler in the bag');
  await write(/^Medications/, '#medications', MEDICATION);
  await expectNoViolations(page, 'IEP with services');

  // The specialist reads both, and suggests a support service.
  await theirs.goto(iepPath);
  await expect(note(/^Medications/, theirs)).toContainText(MEDICATION);
  await expect(theirs.getByRole('button', { name: 'Add services' })).toHaveCount(0);
  await theirs.getByRole('button', { name: 'Suggest a support service' }).click();
  const suggesting = await openedDialog(theirs);
  await suggesting
    .locator('.offered')
    .filter({ hasText: social.nameEn })
    .getByRole('checkbox')
    .check();
  await suggesting.getByRole('button', { name: 'Fill them in' }).click();
  await suggesting.locator('#goal-new').fill('Joins in play');
  await suggesting.locator('#activities-new').fill('A meeting every week');
  await searchIn(suggesting.locator('#staff-new'), teacherName);
  await theirs.getByRole('option', { name: teacherName }).click();
  await expectNoViolations(theirs, 'form of a suggested support service');
  await suggesting.getByRole('button', { name: 'Send to the Supervisors' }).click();
  await expect(theirs.getByRole('dialog')).toHaveCount(0);
  const suggestion = theirs.locator('.suggested app-support-service-item');
  await expect(suggestion).toContainText('Waiting for a Supervisor');
  await expect(suggestion.getByRole('button')).toHaveCount(0);

  // The Supervisor approves it, and it is part of the IEP from then on.
  await page.reload();
  const waiting = plan.locator('.suggested app-support-service-item');
  await expect(waiting).toContainText(social.nameEn);
  await waiting.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(plan.locator('.support app-support-service-item')).toContainText(social.nameEn);
  await expect(waiting).toHaveCount(0);
  await expect(plan.locator('app-history-card')).toContainText('Support service added');

  // The teacher on the care team reads the note for staff. The page does not name the medications.
  const teachers = await newSession(browser);
  await signIn(teachers, email, PASSWORD);
  await teachers.goto(iepPath);
  await expect(note(/^Medical note/, teachers)).toContainText('Has an inhaler in the bag');
  await expect(note(/^Medications/, teachers)).toHaveCount(0);
  await expect(teachers.getByText(MEDICATION)).toHaveCount(0);
  await expectNoViolations(teachers, 'IEP as a teacher on the care team');

  await teachers.context().close();
  await theirs.context().close();
});
