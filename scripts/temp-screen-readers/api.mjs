// Temporary, for the check with the real screen readers. Answers the calls of the app with invented data.
import { createServer } from 'node:http';

const BRANCH = 'b1';
const names = (id, nameAr, nameEn, rest = {}) => ({ id, code: id.toUpperCase(), nameAr, nameEn, ...rest });
const paged = (items, page = 1, pageSize = 100) => ({
  items: items.slice((page - 1) * pageSize, page * pageSize),
  page,
  pageSize,
  totalCount: items.length,
});
const role = { id: 'r1', nameAr: 'مدير فرع', nameEn: 'Branch Manager', systemKey: 'branch_manager', level: 'branch', isActive: true };
const branches = [
  names(BRANCH, 'فرع التجربة', 'Example branch', { isActive: true, roles: [role] }),
  names('b2', 'الفرع الثاني', 'Second branch', { isActive: true, roles: [role] }),
];
const permissions = [
  'education.calendar.view', 'education.structure.view', 'education.groups.view', 'education.groups.manage',
  'identity.users.view', 'identity.users.create', 'organization.branches.view',
  'students.students.view', 'students.students.manage', 'students.parents.manage', 'students.relations.view',
  'students.enrolments.manage', 'students.id_number.change', 'students.students.suspend',
];
const FIRST = [['سامي', 'Sami'], ['نوره', 'Noura'], ['ماجد', 'Majed'], ['ليلى', 'Layla'], ['بدر', 'Badr']];
const STATUS = ['Active', 'Active', 'Applicant', 'Withdrawn', 'Graduated'];
const students = Array.from({ length: 25 }, (_, i) => {
  const [ar, en] = FIRST[i % 5];
  const nameEn = { first: en, father: 'Example', grandfather: null, family: `Number${i + 1}` };
  return {
    id: `st${i + 1}`,
    studentNumber: `RA${1000 + i}`,
    branchId: BRANCH,
    fullNameAr: `${ar} المثال ${i + 1}`,
    fullNameEn: `${en} Example ${i + 1}`,
    nameAr: { first: ar, father: 'المثال', grandfather: null, family: `${i + 1}` },
    nameEn,
    gender: i % 2 ? 'Female' : 'Male',
    idType: 'NationalId',
    idNumber: `100000${1000 + i}`,
    idIssueDate: null,
    idExpiryDate: null,
    dateOfBirth: '2018-03-01',
    nationalityId: 'n1',
    hasPhoto: false,
    address: { city: 'مدينة', district: 'حي', street: 'شارع', buildingNumber: '1', postalCode: null, additionalNumber: null, shortCode: null, unitNumber: null },
    passport: {}, social: {}, noor: {},
    familyId: 'f1',
    status: STATUS[i % 5],
    leftAt: null,
    previousSchools: [],
    createdAt: '2026-01-01T00:00:00Z',
    version: 1,
    gradeId: 'gr1', gradeNameAr: 'الصف الأول', gradeNameEn: 'Grade one',
    groupId: 'g1', groupNameAr: 'المجموعة أ', groupNameEn: 'Group A',
  };
});
const person = (ar, en) => ({
  firstNameAr: ar, fatherNameAr: null, grandfatherNameAr: null, familyNameAr: 'المثال',
  firstNameEn: en, fatherNameEn: null, grandfatherNameEn: null, familyNameEn: 'Example',
  nationalityId: 'n1', idType: 'NationalId', idIssueDate: '2020-03-15', idExpiryDate: '2030-03-15',
  employer: null, educationLevelId: null, alternatePhone: null, homePhone: null, workPhone: null, address: null,
});
const guardian = (id, ar, en, relation, isPrimary) => ({
  userId: id, relation, relationOther: null, kinshipDegree: 1, hasAccess: true, isPrimary,
  isLegalGuardian: isPrimary, isEmergencyContact: !isPrimary, livesWithStudent: true, isAlive: true, priority: 1,
  parent: {
    id, fullName: `${ar} المثال`, fullNameEn: `${en} Example`, email: `${id}@example.test`, phone: '+966500000000',
    isActive: true, hasParentRole: true, invitationPending: false, gender: isPrimary ? 'Male' : 'Female',
    nationalId: '1000000001', occupation: null, person: person(ar, en), version: 1, preferredLanguage: 'ar', isStaff: false,
  },
});
const guardians = [guardian('p1', 'خالد', 'Khaled', 'Father', true), guardian('p2', 'هدى', 'Huda', 'Mother', false)];
const family = {
  id: 'f1', familyCardNumber: '1000000009', headUserId: 'p1', address: students[0].address, membersCount: 4, sonsCount: 1,
  daughtersCount: 1, housingType: null, incomeLevel: null, parentsRelated: false, parentsRelationText: null,
  hasFamilyProblems: false, members: [], version: 1,
};
const year = names('y1', 'العام الأول', 'Year one', { status: 'Active', startDate: '2026-01-01', endDate: '2027-12-31' });
const users = ['هند', 'فهد', 'ريم'].map((ar, i) => ({
  id: `u${i + 5}`, fullName: `${ar} المثال`, fullNameEn: `${['Hind', 'Fahd', 'Reem'][i]} Example`, email: `user${i}@example.test`,
  phoneNumber: null, isActive: i !== 1, invitationPending: i === 2, lastSignInAt: i ? null : '2026-12-01T08:30:00Z',
  createdAt: '2026-01-01T00:00:00Z', roles: [role], employeeCode: `E-${i}`, jobTitle: null,
}));
const session = {
  accessToken: 't', expiresAt: '2099-01-01T00:00:00Z',
  user: { id: 'u1', fullName: 'سارة المثال', email: 'sara@example.test', mustChangePassword: false },
  sessionEndsInSeconds: 36000, activityExtendsSession: true,
};

/** By the end of the address: the longest one that fits answers. */
const ANSWERS = {
  '/auth/refresh': session,
  '/me/permissions': { branchId: BRANCH, permissions, portal: 'staff', portals: ['staff'], isGuardian: false },
  '/me/branches': branches,
  '/me/special-education-scope': { isHeadSupervisor: false, supervisorBranches: [] },
  '/settings/effective': {},
  '/notifications/me': { unreadCount: 2, page: { items: [
    { id: 'n1', titleAr: 'رسالة جديدة', titleEn: 'New message', link: null, createdAt: '2026-12-01T08:30:00Z', readAt: null, portal: 'staff' },
  ] } },
  '/education/home': { academicYearId: 'y1', branches: [{ branchId: BRANCH, groups: 3, groupsWithoutTeacher: 0, unassigned: 0 }] },
  '/students/home': {
    branches: [{ branchId: BRANCH, active: 10, applicants: 5, sheetsToApprove: 1, yearResultsToApprove: 0 }],
    grades: [], myStudents: null, teaching: [], yearResultsWaiting: [],
  },
  '/sections/mine': [], '/pending-objectives/mine': [], '/accommodations/mine': [], '/sessions/mine': paged([]),
  '/sessions/mine/needing-action': paged([]),
  '/sessions/mine/today': { today: null, left: 0, sessions: [], running: null, leftOpen: [], done: [] },
  '/attention-list/mine': { items: [] },
  '/care-team/my-students': paged([]),
  '/conversations/added': paged([]),
  '/education/academic-years': [year],
  '/lists/nationalities': [names('n1', 'الأولى', 'First nationality')],
  '/lists/names': [names('n1', 'الأولى', 'First nationality')],
  '/lists/education-levels': [names('l1', 'جامعي', 'University')],
  '/grades/lookup': [names('gr1', 'الصف الأول', 'Grade one', { isActive: true })],
  '/definitions': paged([names('gr1', 'الصف الأول', 'Grade one', { isActive: true })]),
  '/identity/users': paged(users),
  '/identity/roles': paged([role]),
  '/organization/branches': paged(branches),
  '/parents': guardians,
  '/relations': { guardians, family, siblings: [] },
  '/suspensions': [],
  '/enrolments': [{
    id: 'e1', studentId: 'st1', academicYearId: 'y1', branchId: BRANCH, branchName: 'فرع التجربة', gradeId: 'gr1',
    gradeNameAr: 'الصف الأول', gradeNameEn: 'Grade one', groupId: 'g1', groupNameAr: 'المجموعة أ', groupNameEn: 'Group A',
    programId: null, programNameAr: null, programNameEn: null, startTermId: 't1', startTermNameAr: 'الفصل الأول',
    startTermNameEn: 'Term one', endTermId: null, endTermNameAr: null, endTermNameEn: null, studySystem: null,
    status: 'Enrolled', version: 1,
  }],
};
const KEYS = Object.keys(ANSWERS).sort((a, b) => b.length - a.length);

export async function startApi() {
  const api = { signedIn: true, unknown: new Set(), holds: [], delay: 150, wrongStatus: false };
  /** Requests that fit wait until `release`. */
  api.hold = (method, pattern) => {
    let release;
    const hold = { method, pattern, open: new Promise((r) => (release = r)) };
    api.holds.push(hold);
    return () => {
      api.holds = api.holds.filter((h) => h !== hold);
      release();
    };
  };
  const answer = (method, url, body) => {
    const path = url.pathname;
    if (path.endsWith('/auth/refresh') && !api.signedIn) return [401, { code: 'auth.session_expired' }];
    if (path.endsWith('/auth/login')) {
      if (!body.includes('right')) return [401, { code: 'auth.invalid_credentials' }];
      api.signedIn = true;
      return [200, session];
    }
    if (method === 'GET' && path.endsWith('/v1/students')) {
      const status = url.searchParams.get('status');
      const search = url.searchParams.get('search') ?? '';
      const found = students.filter((s) => (!status || s.status === status) && `${s.fullNameAr} ${s.fullNameEn}`.includes(search));
      return [200, paged(found, Number(url.searchParams.get('page') ?? 1), Number(url.searchParams.get('pageSize') ?? 20))];
    }
    const student = /\/v1\/students\/(st\d+)$/.exec(path);
    if (student) return [200, students.find((s) => s.id === student[1])];
    if (method === 'PUT' && path.endsWith('/status')) return [503, { code: 'common.unavailable' }];
    if (method !== 'GET' && !path.endsWith('/auth/refresh')) return [200, {}];
    const key = KEYS.find((k) => path.endsWith(k));
    if (key) return [200, ANSWERS[key]];
    api.unknown.add(`${method} ${path}`);
    return [404, { code: 'common.not_found' }];
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let sent = '';
    for await (const part of req) sent += part;
    await new Promise((r) => setTimeout(r, api.delay));
    const held = api.holds.find((h) => h.method === req.method && h.pattern.test(url.pathname));
    if (held) await held.open;
    const [status, body] = answer(req.method, url, sent);
    res.writeHead(status, { 'Content-Type': status < 400 ? 'application/json' : 'application/problem+json' });
    res.end(JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  api.address = `http://127.0.0.1:${server.address().port}`;
  api.close = () => (server.close(), server.closeAllConnections());
  return api;
}
