import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, NotificationService, provideHttp, provideTheme } from '@core';
import { expectFocusNotNowOn, expectFocusOn } from '@shared/testing';
import { AssignmentItem } from '../data-access/models';
import { identityRoutes } from '../identity.routes';

@Component({ template: 'forbidden' })
class Forbidden {}

const assignment = (id: string, roleSystemKey: string): AssignmentItem => ({
  id,
  roleId: `role-${id}`,
  roleNameAr: id,
  roleNameEn: id,
  roleSystemKey,
  roleIsActive: true,
  scope: 'branch',
  scopeId: 'b1',
  assignedAt: '2026-01-01T00:00:00Z',
});

const access = {
  userId: 'u1',
  platform: [],
  branches: [
    {
      branchId: 'b1',
      code: 'B1',
      nameAr: 'فرع',
      nameEn: 'Branch',
      isActive: true,
      assignments: [
        assignment('teacher', 'teacher'),
        assignment('supervisor', 'branch_special_education_supervisor'),
      ],
    },
  ],
};

/** Of the user, as Supervisor in Jeddah, where they hold nothing yet. */
const waiting = {
  id: 'w1',
  user: { id: 'u1', fullName: 'هدى', fullNameEn: 'Huda' },
  branch: { id: 'jed', code: 'JED', nameAr: 'جدة', nameEn: 'Jeddah', isActive: true },
  appointedBy: { id: 'u9', fullName: 'ليلى', fullNameEn: 'Layla' },
  appointedAt: '2026-04-07T09:00:00Z',
  branchHasManager: true,
  userIsActive: true,
};

describe('UserAccessPage', () => {
  const ACCESS = '/api/v1/identity/users/u1/access';
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

  async function open(state?: { name: string }, waits: object[] = [], fails = false) {
    const granted = new Set(['identity.supervisors.appoint']);
    TestBed.configureTestingModule({
      imports: [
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
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/identity/users/u1', { state });
    harness.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const answer = (waits: object[]) => {
      http.expectOne(ACCESS).flush({ ...access, waitingAppointments: waits });
      harness.detectChanges();
    };
    if (fails) http.expectOne(ACCESS).flush(null, { status: 503, statusText: 'Unavailable' });
    else answer(waits);
    harness.detectChanges();
    const el = harness.fixture.nativeElement as HTMLElement;
    const settle = async () => {
      harness.detectChanges();
      await new Promise((resolve) => setTimeout(resolve));
      harness.detectChanges();
    };
    const press = async (within: ParentNode, text: string) => {
      [...within.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!.click();
      await settle();
    };
    /** Answers with the request, which goes out once the dialog has closed. */
    const withdraw = async () => {
      await press(el.querySelector('.waiting')!, 'identity.access.withdraw');
      http.expectNone((r) => r.method === 'DELETE');
      await press(document.querySelector('app-confirm-dialog')!, 'identity.access.withdraw');
      return vi.waitFor(() => http.expectOne((r) => r.method === 'DELETE'));
    };
    return { http, el, answer, settle, press, withdraw };
  }

  const cards = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.card')];
  const said = () =>
    TestBed.inject(NotificationService)
      .notifications()
      .map((n) => n.messageKey);

  it('shows an appointment that waits in its branch, also where the user has nothing else', async () => {
    const { el } = await open(undefined, [
      waiting,
      { ...waiting, id: 'w2', branch: { ...waiting.branch, id: 'b1', code: 'B1' } },
    ]);

    // One card for each branch: the one with roles, and the one with nothing but the appointment.
    const [branch, jeddah] = cards(el).slice(-2);
    expect(branch.querySelectorAll('.assignments li')).toHaveLength(2);
    expect(branch.querySelectorAll('.waiting')).toHaveLength(1);
    expect(jeddah.textContent).toContain('جدة');
    expect(jeddah.textContent).not.toContain('identity.access.none');
    const line = jeddah.querySelector('.waiting')!;
    expect(line.textContent).toContain('identity.access.waits');
    expect([...line.querySelectorAll('bdi')].map((b) => b.textContent)).toEqual([
      ...['ليلى', '07/04/2026'],
    ]);
    expect(line.textContent).not.toContain('identity.access.noManager');
  });

  it('says when the branch has no Branch Manager who could approve it', async () => {
    const { el } = await open(undefined, [{ ...waiting, branchHasManager: false }]);
    expect(el.querySelector('.waiting')!.textContent).toContain('identity.access.noManager');
  });

  it('says that the branch is deactivated, and then not that it has no Branch Manager', async () => {
    const branch = { ...waiting.branch, isActive: false };
    const { el } = await open(undefined, [{ ...waiting, branch, branchHasManager: false }]);
    const card = cards(el).at(-1)!;
    expect(card.querySelector('.card-title')!.textContent).toContain('status.inactive');
    expect(card.textContent).not.toContain('identity.access.noManager');
  });

  it('says that the account is deactivated, and still offers to withdraw', async () => {
    const { el } = await open(undefined, [{ ...waiting, userIsActive: false }]);
    const line = el.querySelector('.waiting')!;
    expect(line.textContent).toContain('identity.access.userInactive');
    expect(line.querySelector('button')!.textContent).toContain('identity.access.withdraw');
  });

  it.each(['withdraw', 'remove'])('takes no second click while it works: %s', async (what) => {
    const { http, el, settle, press, withdraw } = await open(undefined, [waiting]);
    const button = () =>
      el.querySelector<HTMLButtonElement>(
        what === 'withdraw' ? '.waiting button' : '.assignments button',
      )!;
    expect(button().disabled).toBe(false);
    let sent;
    if (what === 'withdraw') sent = await withdraw();
    else {
      button().click();
      await settle();
      await press(document.querySelector('app-confirm-dialog')!, 'common.confirm');
      sent = await vi.waitFor(() => http.expectOne((r) => r.method === 'DELETE'));
    }
    await settle();
    expect(button().getAttribute('aria-disabled')).toBe('true');
    button().click();
    await settle();
    // The question of the second click would stand here.
    expect(document.querySelector('app-confirm-dialog')).toBeNull();
    // The dialog gives the focus back to the button that opened it, which a disabled one cannot take.
    expect(button().disabled).toBe(false);
    sent.flush(
      { code: 'identity.delegation.exceeds_scope' },
      { status: 403, statusText: 'Forbidden' },
    );
    await settle();
    expect(button().getAttribute('aria-disabled')).not.toBe('true');
  });

  it('withdraws it, once that is confirmed', async () => {
    const { el, answer, settle, withdraw } = await open(undefined, [waiting]);
    const sent = await withdraw();
    expect(sent.request.url).toBe('/api/v1/identity/users/u1/supervisor-appointments/w1');
    sent.flush(null);
    await settle();
    answer([]);
    expect(el.querySelector('.waiting')).toBeNull();
    expect(said()).toEqual(['identity.access.withdrawn']);
  });

  it('gives the focus of a removed role to the next one, and after the last one to the title of "Add"', async () => {
    const { http, el, settle, press, withdraw } = await open(undefined, [waiting]);
    const names = [...el.querySelectorAll('.assignments button')].map((b) =>
      b.getAttribute('aria-label'),
    );
    expect(names).toEqual(['identity.access.remove · supervisor']);
    const remove = el.querySelector<HTMLButtonElement>('.assignments button')!;
    remove.focus();
    remove.click();
    await settle();
    await press(document.querySelector('app-confirm-dialog')!, 'common.confirm');
    const sent = await vi.waitFor(() => http.expectOne((r) => r.method === 'DELETE'));
    sent.flush(null);
    await settle();
    const [branch] = access.branches;
    const left = { ...branch, assignments: [branch.assignments[0]] };
    http.expectOne(ACCESS).flush({ ...access, branches: [left], waitingAppointments: [waiting] });
    await settle();
    expect(document.activeElement).toBe(el.querySelector('.waiting button'));

    (await withdraw()).flush(null);
    await settle();
    http.expectOne(ACCESS).flush({ ...access, branches: [left], waitingAppointments: [] });
    await settle();
    expect(document.activeElement!.tagName).toBe('H2');
    expectFocusOn('identity.access.add');
  });

  it('stays on "Assign" once the role is given, and says what to choose before it', async () => {
    const { http, el, answer, settle, press } = await open();
    const [name, key] = ['Supervisor', 'branch_special_education_supervisor'];
    const role = { id: 'sup', nameAr: name, nameEn: name, level: 'branch', systemKey: key };
    http.expectOne((r) => r.url.endsWith('/identity/roles')).flush({ items: [role] });
    http
      .expectOne((r) => r.url.endsWith('/branches'))
      .flush({ items: [{ ...access.branches[0], id: 'b1' }] });
    await settle();
    const assign = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('identity.access.assign'),
    )!;
    const choose = async (field: number, text: string) => {
      el.querySelectorAll<HTMLElement>('.add mat-select')[field].click();
      await settle();
      [...document.querySelectorAll<HTMLElement>('mat-option')]
        .find((o) => o.textContent.includes(text))!
        .click();
      await settle();
      assign.focus();
    };
    assign.focus();
    expectFocusNotNowOn('identity.access.assign', 'identity.access.chooseRole');
    await choose(0, 'Supervisor');
    expectFocusNotNowOn('identity.access.assign', 'identity.access.chooseBranch');
    await choose(1, 'فرع');
    await press(el, 'identity.access.assign');
    http.expectOne((r) => r.method === 'POST').flush({ isWaiting: false });
    await settle();
    answer([]);
    await settle();
    expectFocusNotNowOn('identity.access.assign', 'identity.access.chooseRole');
  });

  it('says so and reads again when it was decided meanwhile', async () => {
    const { el, answer, settle, withdraw } = await open(undefined, [waiting]);
    (await withdraw()).flush(
      { code: 'identity.supervisor_appointments.not_found' },
      { status: 404, statusText: 'Not Found' },
    );
    await settle();
    answer([]);
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'identity.errors.identity.supervisor_appointments.not_found',
    );
    expect(el.querySelector('.waiting')).toBeNull();
  });

  it('can be tried again when the access could not be read', async () => {
    const { el, answer, press } = await open(undefined, [], true);
    expect(el.textContent).toContain('common.loadFailed');
    await press(el, 'common.retry');
    answer([waiting]);
    expect(el.textContent).not.toContain('common.loadFailed');
    expect(el.querySelector('.waiting')).toBeTruthy();
  });

  it('shows the name the list passed, and only the Supervisor role can be removed', async () => {
    const { http, el } = await open({ name: 'Person One' });

    expect(el.querySelector('h1')!.textContent).toBe('Person One');
    const items = [...el.querySelectorAll('.assignments li')];
    expect(items.map((li) => !!li.querySelector('button'))).toEqual([false, true]);
    expect(el.querySelector('.add')).toBeTruthy();
    // The API refuses the user's details to this caller.
    http.expectNone('/api/v1/identity/users/u1');
  });

  it('has a general title when opened without a name', async () => {
    const { el } = await open();
    expect(el.querySelector('h1')!.textContent).toBe('identity.access.title');
  });
});
