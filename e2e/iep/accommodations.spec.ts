import { discipline, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  expect,
  expectNoViolations,
  newSession,
  openedDialog,
  run,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from '../support';
import { approveEligible, draftOf, make, makeLinked, publishForm } from './iep-support';

const PASSWORD = 'Placement#2026-pass';

/**
 * Accommodations, placement, session forms and the class timetable of a Draft IEP (masara_docs#81). A new Head Supervisor, who
 * may act for a student of any branch, sets them. Mohamed, a Specialist in Riyadh, is on the care team and suggests an
 * accommodation. A new teacher of Riyadh joins the care team and opens the timetable. Ahmed, the Organization Administrator,
 * registers the student and the teacher. Every name and number here is made up.
 */
test('a Supervisor picks accommodations, a placement and session forms, decides on a suggestion and attaches the class timetable, which a teacher opens', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'IepPlacement');
  const head = await asHeadSupervisor(page, request, 'iep-accommodations');

  const { picked, rating, category } = await discipline(head, studentId, 'IA');
  const accommodation = (prefix: string, type: string) =>
    makeLinked(head, '/api/v1/catalog/accommodations', prefix, category.id, { type });
  const time = await accommodation('E2EIEAA', 'Tests');
  const seat = await accommodation('E2EIEAB', 'ClassroomEnvironment');
  const calculator = await accommodation('E2EIEAC', 'AssistiveTechnology');
  const subject = await make(ahmed, '/api/v1/education/subjects', 'E2EIEAD', {});
  // Mohamed signs a section of its discipline, so the system attaches it to the Draft.
  const form = await make(head, '/api/v1/catalog/session-forms', 'E2EIEAF', {
    attributes: {
      discipline: picked.id,
      questions: [{ text: { ar: 'هل هو هادئ؟', en: 'Calm?' }, timing: 'BeforeSession' }],
    },
  });
  await publishForm(head, form.id);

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

  const email = uniqueEmail('iep-accommodations-teacher');
  const teacher = await ahmed.createUser(`Teacher Placement ${run}`, email, [
    { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('RUH') },
  ]);
  await ApiAs.replaceTemporaryPassword(request, email, teacher.temporaryPassword, PASSWORD);
  await head.post(`/api/v1/diagnosis/students/${studentId}/care-team`, { userId: teacher.id });

  await page.goto(iepPath);
  await page.getByRole('button', { name: 'Start the IEP' }).click();
  const plan = page.locator('app-iep-plan');
  await expect(plan).toBeVisible();

  // Two accommodations are ticked together, one for all subjects and one for a chosen one.
  await page.getByRole('button', { name: 'Add accommodations' }).click();
  const dialog = await openedDialog(page);
  const offered = (name: string) => dialog.locator('.offered').filter({ hasText: name });
  await expect(offered(time.nameEn)).toContainText('Linked to a diagnosis');
  await offered(time.nameEn).getByRole('checkbox').check();
  await offered(seat.nameEn).getByRole('checkbox').check();
  await expectNoViolations(page, 'ticklist of accommodations');
  await dialog.getByRole('button', { name: 'Choose the subjects' }).click();
  await expect(dialog.getByRole('heading', { level: 3 })).toContainText(time.nameEn);
  await dialog.getByRole('button', { name: 'Add the accommodation' }).click();
  await expect(dialog.getByRole('heading', { level: 3 })).toContainText(seat.nameEn);
  await dialog.getByRole('radio', { name: 'Some subjects' }).check();
  await dialog.getByRole('checkbox', { name: subject.nameEn }).check();
  await dialog.getByLabel('Note').fill('Near the board');
  await expectNoViolations(page, 'form of a new accommodation');
  await dialog.getByRole('button', { name: 'Add the accommodation' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const added = plan.locator('.accommodations app-accommodation-item');
  await expect(added).toHaveCount(2);
  await expect(added.filter({ hasText: time.nameEn })).toContainText('All subjects');
  await expect(added.filter({ hasText: seat.nameEn })).toContainText(subject.nameEn);
  await expect(added.filter({ hasText: seat.nameEn })).toContainText('Near the board');

  // The two fields are there for partial inclusion only.
  const placement = plan.locator('app-placement-card');
  await placement.getByRole('button', { name: 'Choose the placement' }).click();
  await placement.getByRole('radio', { name: 'Resource room' }).check();
  await expect(placement.locator('#periods-per-week')).toHaveCount(0);
  await placement.getByRole('radio', { name: 'Partial inclusion' }).check();
  await placement.locator('#periods-per-week').fill('6');
  await expectNoViolations(page, 'form of the placement');
  await placement.getByRole('button', { name: 'Save' }).click();
  await expect(placement).toContainText('Partial inclusion');
  await expect(placement.locator('dd').first()).toHaveText('6');

  // The specialist suggests one, and the Supervisor approves it.
  await theirs.goto(iepPath);
  await expect(theirs.getByRole('button', { name: 'Add accommodations' })).toHaveCount(0);
  await theirs.getByRole('button', { name: 'Suggest an accommodation' }).click();
  const suggesting = await openedDialog(theirs);
  await suggesting
    .locator('.offered')
    .filter({ hasText: calculator.nameEn })
    .getByRole('checkbox')
    .check();
  await suggesting.getByRole('button', { name: 'Choose the subjects' }).click();
  await suggesting.getByRole('button', { name: 'Send to the Supervisors' }).click();
  await expect(theirs.getByRole('dialog')).toHaveCount(0);
  const suggestion = theirs.locator('.suggested app-accommodation-item');
  await expect(suggestion).toContainText('Waiting for a Supervisor');
  await expect(suggestion.getByRole('button')).toHaveCount(0);
  await page.reload();
  const waiting = plan.locator('.suggested app-accommodation-item');
  await expect(waiting).toContainText(calculator.nameEn);
  await waiting.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(added).toHaveCount(3);
  await expect(waiting).toHaveCount(0);

  // The session form that the system attached is removed, and added again by the Supervisor.
  const forms = plan.locator('app-session-forms-card');
  const attached = forms.locator('li').filter({ hasText: form.nameEn });
  await expect(attached).toContainText('Attached by the system');
  await attached.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(attached).toHaveCount(0);
  await forms.getByRole('button', { name: 'Add session forms' }).click();
  await offered(form.nameEn).getByRole('button', { name: 'Add this form' }).click();
  await expect(offered(form.nameEn)).toContainText('This IEP has it');
  await expectNoViolations(page, 'offer of session forms');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(attached).toContainText('Added by');

  // The timetable is attached, and the teacher on the care team opens it.
  const timetable = plan.locator('app-class-timetable-card');
  await timetable.locator('#class-timetable').setInputFiles({
    name: 'class.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await timetable.getByRole('button', { name: 'Attach the file' }).click();
  await expect(timetable.getByRole('button', { name: 'Download class.pdf' })).toBeVisible();
  await expect(plan.locator('app-history-card')).toContainText('Regular class timetable attached');
  await expectNoViolations(page, 'IEP with accommodations, placement, forms and timetable');

  const teachers = await newSession(browser);
  await signIn(teachers, email, PASSWORD);
  await teachers.goto(iepPath);
  const theirFile = teachers.getByRole('button', { name: 'Download class.pdf' });
  await expect(theirFile).toBeVisible();
  await expect(teachers.getByRole('button', { name: 'Who opened it' })).toHaveCount(0);
  const download = teachers.waitForEvent('download');
  await theirFile.click();
  expect((await download).suggestedFilename()).toBe('class.pdf');

  await timetable.getByRole('button', { name: 'Who opened it' }).click();
  await expect(page.getByRole('dialog')).toContainText(`Teacher Placement ${run}`);

  await teachers.context().close();
  await theirs.context().close();
});
