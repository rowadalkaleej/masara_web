import { APIRequestContext, Browser, Page } from '@playwright/test';
import { discipline, item, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  choose,
  code,
  dayFromNow,
  expect,
  newSession,
  openYear,
  openedDialog,
  run,
  searchIn,
  signIn,
  switchBranch,
  uniqueEmail,
} from '../support';

/** What the specs of the IEP start from: catalog entries, an approved diagnosis and the Draft that comes of it. */

export const RANGES = '/api/v1/catalog/age-ranges';
export const TEMPLATES = '/api/v1/catalog/iep-templates';

export const templateSettings = (months: number, familyRole: string) => ({
  length: 'Months',
  lengthMonths: months,
  noticeDays: 14,
  graceDays: 7,
  behaviourPlan: 'Hidden',
  transitionPlan: 'Hidden',
  familyRole,
  consultation: 'Hidden',
  masteryRule: { sessions: 3, consecutive: true },
  guardianSees: ['Progress'],
  whenToUse: { ar: `خطة مدتها ${months}`, en: `For an IEP of ${months} months` },
});

/** Active ranges never overlap, so those of an earlier run make room. Its templates go too. */
export async function deactivate(api: ApiAs, segment: string, prefix: string) {
  const { items } = await api.get<{ items: { id: string }[] }>(
    `${segment}?status=active&search=${prefix}&page=1&pageSize=100`,
  );
  for (const { id } of items) await api.send('post', `${segment}/${id}/deactivate`, null);
}

/** Makes a catalog entry of this run. */
export async function make(api: ApiAs, segment: string, prefix: string, rest: object) {
  const entry = code(prefix);
  const nameEn = `N ${entry}`;
  const { id } = await api.post<{ id: string }>(segment, {
    code: entry,
    nameAr: `ع ${entry}`,
    nameEn,
    ...rest,
  });
  return { id, nameEn };
}

/** Publishes the Draft of a session form. Until then no IEP is offered the form. */
export async function publishForm(head: ApiAs, formId: string): Promise<void> {
  const form = `/api/v1/catalog/session-forms/${formId}`;
  const { version } = await head.get<{ version: number }>(form);
  await head.post(`${form}/publish`, { reachesActiveIeps: false }, version);
}

/** Makes a catalog entry of this run that is offered to students with a diagnosis of this category. */
export async function makeLinked(
  api: ApiAs,
  segment: string,
  prefix: string,
  categoryId: string,
  attributes: object,
) {
  const made = await make(api, segment, prefix, { attributes });
  const link = `/api/v1/catalog/medical-categories/${categoryId}/links/${made.id}`;
  await api.send('put', link, null);
  return made;
}

/** Mohamed fills and signs the only section, and the Supervisor approves the diagnosis as Eligible. */
export async function approveEligible(
  supervisor: Page,
  specialist: Page,
  names: { discipline: string; item: string; category: string },
) {
  const diagnosisPath = new URL(supervisor.url()).pathname;
  await supervisor.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = await openedDialog(supervisor);
  await choose(dialog.locator('#section-discipline'), names.discipline);
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const section = supervisor.locator('app-sections-card .section');
  await expect(section).toHaveCount(1);
  await specialist.goto((await section.getByRole('link').getAttribute('href'))!);

  await item(specialist, names.item).getByRole('radio', { name: '4', exact: true }).check();
  await specialist.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = specialist.getByRole('dialog');
  const weak = dialog.locator('.weak-point');
  await expect(weak).toHaveCount(1);
  await weak.getByRole('radio', { name: 'Add to IEP' }).check();
  await weak.getByLabel('Priority').fill('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(specialist.getByText('Signed by')).toBeVisible();

  await supervisor.goto(`${diagnosisPath}/review`);
  await searchIn(supervisor.locator('#approval-category'), names.category);
  await supervisor.getByRole('option', { name: names.category }).click();
  await supervisor.getByRole('radio', { name: 'Eligible', exact: true }).check();
  await supervisor.getByRole('button', { name: 'Approve the educational diagnosis' }).click();
  await supervisor
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve the educational diagnosis' })
    .click();
  await expect(supervisor.locator('app-educational-state')).toHaveText('Approved');
}

/** The menu in the title bar of an IEP, and one of its items. */
export async function fromMenu(page: Page, menu: string, item: string) {
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

/** `2026-06-25` as the pages show it. */
export const shown = (day: string) => day.split('-').reverse().join('/');

/** The id of the student's Draft, which the system makes a moment after the approval. */
export async function draftOf(api: ApiAs, studentId: string): Promise<string> {
  let ieps: { id: string }[] = [];
  await expect
    .poll(
      async () => {
        ieps = await api.get<{ id: string }[]>(`/api/v1/iep/students/${studentId}/ieps`);
        return ieps.length;
      },
      { timeout: 60_000 },
    )
    .toBe(1);
  return ieps[0].id;
}

/** Nine digits that no other person of this run has. */
const digits = (offset: number) => String((Date.now() + offset) % 1_000_000_000).padStart(9, '0');

/**
 * Puts an applicant of the Riyadh branch in a group of a new grade there, with a new teacher as its class teacher, who is ready
 * to sign in. A guardian is added, because nobody is enrolled without one. `moveTo` moves the student to a group of the same
 * grade in another branch. `email` is a prefix that no other spec uses, and so is `code`, for the entries of Education.
 */
export async function enrolInClass(
  request: APIRequestContext,
  ahmed: ApiAs,
  studentId: string,
  names: { email: string; password: string; code: string },
) {
  const education = '/api/v1/education';
  const riyadh = await ahmed.branchId('RUH');
  const year = await openYear(ahmed);
  const stage = await make(ahmed, `${education}/stages`, `${names.code}S`, {});
  const grade = await make(ahmed, `${education}/grades`, `${names.code}G`, { parentId: stage.id });
  const subject = await make(ahmed, `${education}/subjects`, `${names.code}M`, {});
  const groupIn = (branchId: string, key: string) =>
    make(ahmed, `${education}/branches/${branchId}/groups`, `${names.code}${key}`, {
      academicYearId: year.id,
      gradeId: grade.id,
      capacity: 20,
    });
  const group = await groupIn(riyadh, 'R');

  const teacherEmail = uniqueEmail(names.email);
  const teacher = await ahmed.post<{ userId: string; temporaryPassword: string }>(
    `${education}/branches/${riyadh}/teachers`,
    {
      person: { fullName: `Class teacher ${run}`, email: teacherEmail, preferredLanguage: 'en' },
      specialization: {
        subjectIds: [subject.id],
        primarySubjectId: subject.id,
        gradeIds: [grade.id],
        specializationIds: [],
      },
      otherBranchIds: [],
      sendInvitation: false,
    },
  );
  await ApiAs.replaceTemporaryPassword(
    request,
    teacherEmail,
    teacher.temporaryPassword,
    names.password,
  );
  await ahmed.post(`${education}/branches/${riyadh}/assignments`, {
    userId: teacher.userId,
    academicYearId: year.id,
    kind: 'ClassTeacher',
    groupId: group.id,
    role: 'Lead',
  });

  const student = `/api/v1/students/${studentId}`;
  await ahmed.post(`${student}/parents`, {
    parent: {
      email: uniqueEmail(`${names.email}-father`, 'parents.test'),
      phone: `05${digits(1).slice(1)}`,
      gender: 'Male',
      nationalId: `1${digits(2)}`,
      person: {
        firstNameAr: 'خالد',
        fatherNameAr: 'محمد',
        familyNameAr: `التجريبي ${run}`,
        idType: 'NationalId',
      },
    },
    link: { relation: 'Father', hasAccess: true },
  });
  await ahmed.post(`${student}/enrolments`, {
    academicYearId: year.id,
    gradeId: grade.id,
    groupId: group.id,
  });
  return {
    teacherEmail,
    subject,
    moveTo: async (toBranchId: string): Promise<void> => {
      const { id: groupId } = await groupIn(toBranchId, 'O');
      await ahmed.post(`${student}/transfer`, { toBranchId, gradeId: grade.id, groupId });
    },
  };
}

interface Goals {
  id: string;
  objectives: { id: string; isPending: boolean; performance: { en: string | null } }[];
}
interface IepAnswer {
  academicServices: Goals[];
  skillServices: Goals[];
}

/**
 * Somebody on the care team, or a Supervisor, writes an objective in own words for a domain. It waits for a Supervisor. `head`
 * looks up the domain: a specialist of several branches reads the catalog only while working in one of them.
 */
export async function writePending(
  head: ApiAs,
  author: ApiAs,
  iepId: string,
  words: string,
): Promise<string> {
  const domains = await head.get<{ id: string; code: string }[]>('/api/v1/catalog/domains/lookup');
  const inBoth = (text: string) => ({ ar: text, en: text });
  const answer = await author.post<IepAnswer>(`/api/v1/iep/ieps/${iepId}/pending-objectives`, {
    wording: {
      performance: inBoth(words),
      condition: inBoth('In class'),
      criterion: inBoth('8 of 10'),
    },
    pointIds: [],
    domainId: domains.find((d) => d.code !== 'ACD')!.id,
    subjectId: null,
  });
  const { id } = [...answer.academicServices, ...answer.skillServices]
    .flatMap((goal) => goal.objectives)
    .find((o) => o.isPending && o.performance.en === words)!;
  return id;
}

/** A Supervisor writes an objective in own words for a domain, and approves it. Nobody is responsible for it yet. */
export async function writeApproved(head: ApiAs, iepId: string, words: string): Promise<string> {
  const id = await writePending(head, head, iepId, words);
  await head.post(`/api/v1/iep/ieps/${iepId}/objectives/${id}/approve`, null);
  return id;
}

/** The same, and `userId`, who is on the care team, is responsible for it. */
export async function writeWithResponsible(
  head: ApiAs,
  iepId: string,
  words: string,
  userId: string,
): Promise<string> {
  const id = await writeApproved(head, iepId, words);
  await head.send('put', `/api/v1/iep/ieps/${iepId}/objectives/${id}/responsible`, { userId });
  return id;
}

/**
 * Activates a Draft through the API, for a spec that starts from an Active IEP. What it lacks is added first: a placement, an
 * objective and a session service, both with `providerId`, who is on the care team. `serviceId` is an entry of the catalog.
 */
export async function activate(
  head: ApiAs,
  iepId: string,
  {
    providerId,
    serviceId,
    mode = 'Individual',
    endDate = dayFromNow(200),
    guardianSees = ['GoalsAndObjectives', 'Services'],
  }: {
    providerId: string;
    serviceId: string;
    /** One that the catalog offers for the service. */
    mode?: 'Individual' | 'Group';
    endDate?: string;
    guardianSees?: string[];
  },
): Promise<void> {
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const { missing } = await head.get<{ missing: string[] }>(`${iep}/activation`);
  if (missing.includes('Placement')) {
    await head.send('put', `${iep}/placement`, { kind: 'ResourceRoom' });
  }
  if (missing.includes('ApprovedObjective')) {
    await writeWithResponsible(head, iepId, 'Counts to ten', providerId);
  }
  if (missing.includes('SessionService')) {
    await head.post(`${iep}/session-services`, { serviceId, providerId, mode });
  }
  await head.post(`${iep}/activate`, { endDate, guardianSees });
}

/** The addresses of the first sessions of the only service, by number. None of them has a day. */
export async function sessionPaths(head: ApiAs, iepId: string): Promise<string[]> {
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const { services } = await head.get<{ services: { id: string }[] }>(`${iep}/sessions`);
  const { items } = await head.get<{ items: { id: string }[] }>(
    `${iep}/session-services/${services[0].id}/sessions/undated`,
  );
  return items.map(({ id }) => `/iep/sessions/${id}`);
}

/** Records a review of an Active IEP through the API, with the same decision for each of its goals. */
export async function recordReview(
  head: ApiAs,
  iepId: string,
  {
    reviewedDaysAgo = 1,
    decision = 'Continue',
    recommendations,
  }: {
    reviewedDaysAgo?: number;
    decision?: 'Continue' | 'Change' | 'Stop';
    recommendations: string;
  },
): Promise<void> {
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const { academicServices, skillServices } = await head.get<IepAnswer>(iep);
  await head.post(`${iep}/reviews`, {
    reviewedOn: dayFromNow(-reviewedDaysAgo),
    decisions: [...academicServices, ...skillServices].map(({ id }) => ({ goalId: id, decision })),
    recommendations,
  });
}

/** Completes an Active IEP through the API, for a spec that starts from a Completed one. Nothing on it may wait for a Supervisor. */
export async function complete(head: ApiAs, iepId: string): Promise<void> {
  await head.post(`/api/v1/iep/ieps/${iepId}/complete`, null);
}

/** Cancels a Draft or an Active IEP through the API. */
export async function cancelIep(
  head: ApiAs,
  iepId: string,
  reason = 'Made by mistake',
): Promise<void> {
  await head.post(`/api/v1/iep/ieps/${iepId}/cancel`, { reason });
}

/**
 * A Draft that a new Head Supervisor, who may act for a student of any branch, has started. Mohamed, a Specialist in Riyadh,
 * signed the only section, so he is on the care team: `specialistId`. Ahmed, the Organization Administrator, registers the
 * student. No two calls of a run may share a name.
 */
export async function startedDraft(
  { page, request, browser }: { page: Page; request: APIRequestContext; browser: Browser },
  names: {
    about: string;
    email: string;
    discipline: string;
    service: string;
    /** That of the service in the catalog. */
    mode?: 'Individual' | 'Group';
  },
) {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, names.about);
  const head = await asHeadSupervisor(page, request, names.email);
  const { picked, rating, category } = await discipline(head, studentId, names.discipline);
  const service = await makeLinked(head, '/api/v1/catalog/services', names.service, category.id, {
    mode: names.mode ?? 'Individual',
    sessionMinutes: 45,
    sessionsPerWeek: 2,
  });

  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  await approveEligible(page, theirs, {
    discipline: picked.nameEn,
    item: rating.nameEn,
    category: category.nameEn,
  });
  const iepId = await draftOf(head, studentId);
  await head.post(`/api/v1/iep/ieps/${iepId}/start`, null);
  const { careTeam } = await head.get<{ careTeam: { user: { id: string } }[] }>(
    `/api/v1/iep/ieps/${iepId}`,
  );
  return {
    ahmed,
    head,
    theirs,
    studentId,
    iepId,
    service,
    category,
    specialistId: careTeam[0].user.id,
  };
}
