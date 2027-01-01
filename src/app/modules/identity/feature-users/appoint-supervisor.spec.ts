import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { expectFocusWaitsOn } from '@shared/testing';
import { identityRoutes } from '../identity.routes';

@Component({ template: 'forbidden' })
class Forbidden {}

const role = (id: string, systemKey: string, level: 'branch' | 'platform') => ({
  ...{ id, nameAr: id, nameEn: id, description: null, level, isSystem: true, systemKey },
  ...{ isActive: true, userCount: 0, permissionCount: 0 },
});
const roles = [
  role('teacher', 'teacher', 'branch'),
  role('supervisor', 'branch_special_education_supervisor', 'branch'),
  role('head', 'special_education_supervisor', 'platform'),
  role('administrator', 'company_admin', 'platform'),
];
const branches = ['ruh', 'jed'].map((id) => ({
  ...{ id, code: id.toUpperCase(), nameAr: id, nameEn: id, isActive: true },
}));

/** Works in Riyadh with this role, and opens the address. */
async function open(url: string, systemKey: string, permissions: string[]) {
  const granted = new Set(permissions);
  TestBed.configureTestingModule({
    imports: [
      MatIconTestingModule,
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideRouter(
        [
          { path: 'identity', children: identityRoutes },
          { path: 'forbidden', component: Forbidden },
        ],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          permissions: () => granted,
          hasPermission: (p: string | string[]) => [p].flat().every((code) => granted.has(code)),
          hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
          switchBranch: async (id: string) => context.select(id),
        },
      },
    ],
  });
  const context = TestBed.inject(BranchContextService);
  context.replace({
    userId: 'me',
    branches: branches.map((b) => ({
      ...b,
      roles: [{ id: systemKey, nameAr: '', nameEn: '', systemKey }],
    })),
    activeBranchId: 'ruh',
  });
  const harness = await RouterTestingHarness.create();
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  const http = TestBed.inject(HttpTestingController);
  const el = harness.fixture.nativeElement as HTMLElement;
  const settle = async (ms = 0) => {
    harness.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, ms));
    harness.detectChanges();
  };
  const page = (items: unknown[]) => ({ items, page: 1, pageSize: 100, totalCount: items.length });
  /** Those of a page that was left are cancelled. */
  const answer = (url: string, body: object) =>
    http
      .match((r) => r.url === url)
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush(body));
  const answerLists = () => {
    answer('/api/v1/identity/users/u1/access', {
      ...{ userId: 'u1', platform: [], branches: [], waitingAppointments: [] },
    });
    answer('/api/v1/identity/roles', page(roles));
    answer('/api/v1/organization/branches', page(branches));
  };
  return {
    ...{ context, router, http, el, settle, answerLists },
    openUser: async () => {
      await router.navigateByUrl('/identity/users/u1');
      await settle();
      answerLists();
      await settle();
    },
    /** What the list of roles offers. Given one, chooses it. */
    offered: async (choose?: string, within = 'app-user-access') => {
      el.querySelector<HTMLElement>(`${within} .mat-mdc-select-trigger`)!.click();
      await settle();
      const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
      const names = options.map((o) => o.textContent!.split('·')[0].trim());
      if (choose) options[names.indexOf(choose)].click();
      await settle();
      return names;
    },
    assign: async () => {
      el.querySelector<HTMLElement>('app-user-access .add > button')!.click();
      await settle();
      return http.expectOne((r) => r.method === 'POST').request.body as unknown;
    },
  };
}

const APPOINTS = ['identity.supervisors.appoint', 'identity.access.assign'];

describe('appointing a supervisor from the home page', () => {
  afterEach(() => {
    localStorage.clear();
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  it('works in the branch of the link, lists the users of all, and offers that branch first', async () => {
    const page = await open('/identity/users?inBranch=jed', 'company_admin', APPOINTS);
    expect(page.router.url).toBe('/identity/users');
    expect(page.context.activeBranchId()).toBe('jed');
    await page.settle(300);
    const users = page.http.expectOne((r) => r.url === '/api/v1/identity/users');
    expect(users.request.params.has('branchId')).toBe(false);

    await page.openUser();
    await page.offered('supervisor');
    expect(page.el.querySelectorAll('app-user-access app-list-select')).toHaveLength(2);
    expect(await page.assign()).toEqual({ roleId: 'supervisor', branchId: 'jed' });
  });

  it.each([
    [true, 'identity.access.appointed'],
    [false, 'identity.access.assigned'],
  ])('says whether the appointment waits: %s', async (isWaiting, says) => {
    const page = await open('/identity/users', 'company_admin', APPOINTS);
    await page.openUser();
    await page.offered(isWaiting ? 'supervisor' : 'teacher');
    page.el.querySelector<HTMLElement>('app-user-access .add > button')!.click();
    page.http.expectOne((r) => r.method === 'POST').flush({ id: 'x1', isWaiting });
    await page.settle();
    const said = TestBed.inject(NotificationService).notifications();
    expect(said.map((n) => n.messageKey)).toEqual([says]);
  });

  it('says before a new user is saved that the appointment as Supervisor waits', async () => {
    const page = await open('/identity/users/new', 'company_admin', [
      ...APPOINTS,
      'identity.users.create',
    ]);
    await page.settle();
    page.answerLists();
    await page.settle();
    const add = [...page.el.querySelectorAll('button')].find((b) =>
      b.textContent!.includes('identity.users.addRole'),
    )!;
    const says = () => page.el.textContent!.includes('identity.users.supervisorWaits');
    add.click();
    await page.settle();
    await page.offered('teacher', '.row');
    expect(says()).toBe(false);
    await page.offered('supervisor', '.row');
    expect(says()).toBe(true);
  });

  it('leaves the filter by branch as it is, and the branch the user works in', async () => {
    const page = await open('/identity/users?branchId=jed', 'company_admin', APPOINTS);
    expect(page.router.url).toBe('/identity/users?branchId=jed');
    expect(page.context.activeBranchId()).toBe('ruh');
    await page.settle(300);
    const users = page.http.expectOne((r) => r.url === '/api/v1/identity/users');
    expect(users.request.params.get('branchId')).toBe('jed');
  });

  it.each(['company_admin', 'platform_admin'])(
    'lets %s appoint a Head Supervisor, for whom no branch is asked or sent',
    async (administrator) => {
      const page = await open('/identity/users', administrator, APPOINTS);
      await page.openUser();
      expect(await page.offered('head')).toEqual(['teacher', 'supervisor', 'head']);
      expect(page.el.querySelectorAll('app-user-access app-list-select')).toHaveLength(1);
      expect(await page.assign()).toEqual({ roleId: 'head', branchId: null });
    },
  );

  it.each([
    [
      'a Branch Manager',
      'branch_manager',
      ['identity.access.assign', 'identity.supervisors.appoint'],
      ['teacher', 'supervisor'],
    ],
    [
      'a Head Supervisor',
      'special_education_supervisor',
      ['identity.supervisors.appoint'],
      ['supervisor'],
    ],
  ])('does not offer it to %s, whom the API would refuse', async (_, key, permissions, offered) => {
    const page = await open('/identity/users', key, permissions);
    await page.openUser();
    expect(await page.offered()).toEqual(offered);
  });
});

describe('creating a user', () => {
  const press = async (page: Awaited<ReturnType<typeof open>>, button: HTMLElement) => {
    button.focus();
    button.click();
    await page.settle();
  };
  const named = (page: Awaited<ReturnType<typeof open>>, name: string) =>
    [...page.el.querySelectorAll('button')].find(
      (b) => b.textContent!.includes(name) || b.getAttribute('aria-label') === name,
    )!;

  it('gives the focus of a removed role to the next one, and after the last one to "Add"', async () => {
    const page = await open('/identity/users/new', 'company_admin', [
      'identity.users.view',
      'identity.users.create',
    ]);
    await page.settle();
    for (let i = 0; i < 2; i++) await press(page, named(page, 'identity.users.addRole'));
    // By their place: a role that was not chosen yet has no name.
    expect(named(page, 'identity.users.removeRole 2')).toBeDefined();
    await press(page, named(page, 'identity.users.removeRole 1'));
    expect(document.activeElement).toBe(named(page, 'identity.users.removeRole 1'));
    await press(page, named(page, 'identity.users.removeRole 1'));
    expect(document.activeElement).toBe(named(page, 'identity.users.addRole'));
  });

  it('gives the focus to the title once the user is there, because the form goes', async () => {
    const page = await open('/identity/users/new', 'company_admin', [
      'identity.users.view',
      'identity.users.create',
    ]);
    await page.settle();
    for (const [id, text] of [
      ['fullName', 'Huda'],
      ['email', 'huda@example.test'],
    ]) {
      const input = page.el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
    }
    const create = named(page, 'identity.users.create');
    await press(page, create);
    expectFocusWaitsOn('identity.users.create');
    page.http
      .expectOne((r) => r.method === 'POST')
      .flush({ user: { id: 'u5', email: 'huda@example.test' }, temporaryPassword: null });
    await page.settle();
    expect(create.isConnected).toBe(false);
    expect(document.activeElement).toBe(page.el.querySelector('h1'));
  });
});
