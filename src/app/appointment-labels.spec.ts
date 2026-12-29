import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { AuthService, BranchContextService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { homeRoutes } from '@modules/home/home.routes';
import { identityRoutes } from '@modules/identity/identity.routes';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
import arIdentity from '../../public/i18n/identity/ar.json';
import enIdentity from '../../public/i18n/identity/en.json';

const arabic = {
  language: 'ar' as const,
  translations: { ...arRoot, home: arHome, identity: arIdentity, diagnosis: arDiagnosis },
};
const english = {
  language: 'en' as const,
  translations: { ...enRoot, home: enHome, identity: enIdentity, diagnosis: enDiagnosis },
};

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(home|identity|diagnosis|common|level)\.\w|[{}]|undefined|null/;
const REASON = 'لدينا مشرف في الفرع';

const riyadh = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true };
const waiting = {
  id: 'w1',
  user: { id: 'u1', fullName: 'هدى', fullNameEn: 'Huda' },
  branch: riyadh,
  askedBy: { id: 'u9', fullName: 'ليلى', fullNameEn: 'Layla' },
  askedAt: '2026-04-07T09:00:00Z',
  branchHasManager: false,
};
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

/** Opens a page as the Branch Manager of Riyadh who may also appoint, and answers each request with what is given for it. */
async function open(
  url: string,
  { language, translations }: typeof arabic | typeof english,
  answers: Record<string, unknown>,
) {
  TestBed.overrideProvider(AuthService, {
    useValue: {
      accessToken: () => null,
      isAuthenticated: () => false,
      user: () => ({ fullName: 'سارة', fullNameEn: 'Sara' }),
      portal: () => 'staff',
      permissions: () => new Set(),
      // Without it the page of a user is their roles alone.
      hasPermission: (p: string) => p !== 'identity.users.view',
      hasPermissionAny: () => true,
    },
  });
  TestBed.overrideProvider(MatIconRegistry, { useValue: new FakeMatIconRegistry() });
  TestBed.overrideProvider(BranchContextService, {
    useValue: {
      branches: () => [{ ...riyadh, roles: [] }],
      activeBranchId: () => 'ruh',
      activeBranch: () => ({ ...riyadh, roles: [] }),
      holdsRole: (keys: string[]) => keys.includes('branch_manager'),
    },
  });
  const page = await openCatalog(
    url,
    [
      { path: 'home', children: homeRoutes },
      { path: 'identity', children: identityRoutes },
    ],
    [],
    { language, translations },
  );
  // The security events wait for the filters to rest.
  await new Promise((resolve) => setTimeout(resolve, 200));
  await page.tick();
  const paged = { items: [], page: 1, pageSize: 20, totalCount: 0 };
  const none: Record<string, unknown> = {
    '/identity/roles': paged,
    '/organization/branches': paged,
  };
  for (const request of page.http.match(() => true)) {
    const path = request.request.url.replace('/api/v1', '');
    request.flush((answers[path] ?? none[path] ?? (path.endsWith('/home') ? null : [])) as object);
  }
  await page.tick();
  return page;
}

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the waiting appointment of a Supervisor, with the real translations', () => {
  afterEach(() => {
    localStorage.removeItem('masara.lang');
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  it.each([
    { ...arabic, title: 'تعيين مشرف بانتظار موافقتك · هدى', detail: 'الرياض' },
    { ...english, title: 'Appointment of a Supervisor to decide · Huda', detail: 'Riyadh' },
  ])('is a task of the Branch Manager ($language)', async ({ title, detail, ...given }) => {
    const { el } = await open('/home', given, { '/identity/supervisor-appointments': [waiting] });
    const row = el.querySelector('app-task-row')!;
    expect(words(row.querySelector('.title')!)).toBe(title);
    expect(words(row.querySelector('.detail')!)).toBe(detail);
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/identity/supervisor-appointments');
    expect(el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, texts: ['تعيينات بانتظار موافقتك', 'هدى', 'ليلى', 'موافقة', 'رفض'] },
    { ...english, texts: ['Waiting appointments', 'Huda', 'Layla', 'Approve', 'Decline'] },
  ])('has every text in the list ($language)', async ({ texts, ...given }) => {
    const { el } = await open('/identity/supervisor-appointments', given, {
      '/identity/supervisor-appointments': [waiting],
    });
    for (const text of texts) expect(words(el)).toContain(text);
    expect(el.textContent).not.toMatch(RAW);
    // Several rows have the same words on their buttons.
    const names = [...el.querySelectorAll('td button')].map((b) => b.getAttribute('aria-label'));
    for (const name of names) expect(name).toContain(texts[1]);
  });

  it.each([
    {
      ...arabic,
      says: 'مشرف التربية الخاصة بانتظار موافقة مدير الفرع عُيّن من قِبل ليلى',
      noManager: 'ليس لهذا الفرع مدير بعد',
    },
    {
      ...english,
      says: 'Special Education Supervisor Waiting for the Branch Manager Appointed by Layla',
      noManager: 'This branch has no Branch Manager yet',
    },
  ])('stands on the page of the user ($language)', async ({ says, noManager, ...given }) => {
    const { el } = await open('/identity/users/u1', given, {
      '/identity/users/u1/access': {
        ...{ userId: 'u1', platform: [], branches: [] },
        waitingAppointments: [waiting],
      },
    });
    const line = el.querySelector('.waiting')!;
    const parts = [...line.children].map(words).join(' ');
    expect(parts).toContain(says);
    expect(parts).toContain(noManager);
    expect(el.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      types: ['تعيين مشرف', 'الموافقة على تعيين مشرف', 'رفض تعيين مشرف', 'سحب تعيين مشرف'],
    },
    {
      ...english,
      types: [
        'Supervisor appointed',
        'Appointment of a Supervisor approved',
        'Appointment of a Supervisor declined',
        'Appointment of a Supervisor withdrawn',
      ],
    },
  ])('has its steps in the security activity ($language)', async ({ types, ...given }) => {
    const event = (type: string, details: object | null = null) => ({
      ...{ id: type, type, occurredAt: '2026-04-07T09:00:00Z', details },
      ...{ actorUserId: 'u9', actorName: 'ليلى', targetUserId: 'u1', targetName: 'هدى' },
      ...{
        targetEmail: null,
        scopeType: 'branch',
        scopeId: 'ruh',
        ipAddress: '::1',
        userAgent: '-',
      },
    });
    const items = [
      event('supervisorAppointmentAsked'),
      event('supervisorAppointmentApproved'),
      event('supervisorAppointmentDeclined', { reason: REASON }),
      event('supervisorAppointmentWithdrawn'),
    ];
    const { el, tick } = await open('/identity/security-activity', given, {
      '/identity/security-events': { items, page: 1, pageSize: 20, totalCount: 4 },
    });
    const links = [...el.querySelectorAll<HTMLElement>('td .link-button')];
    expect(links.map(words)).toEqual(types);
    links[2].click();
    await tick();
    const dialog = document.querySelector('app-security-event-details')!;
    expect(words(dialog)).toContain(types[2]);
    // What a person wrote follows the direction of its own words, and stands beside its label.
    const reason = [...dialog.querySelectorAll('dd')].at(-1)!;
    expect(reason.querySelector('bdi')?.textContent).toBe(REASON);
    expect(reason.hasAttribute('dir')).toBe(false);
    expect(dialog.textContent).not.toMatch(RAW);
  });
});
