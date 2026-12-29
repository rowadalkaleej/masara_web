import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
import { identityRoutes } from '../identity.routes';

@Component({ template: 'forbidden' })
class Forbidden {}

const PAGE = '/identity/supervisor-appointments';
const LIST = '/api/v1/identity/supervisor-appointments';
const riyadh = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true };
const huda = {
  id: 'w1',
  user: { id: 'u1', fullName: 'هدى', fullNameEn: 'Huda' },
  branch: riyadh,
  appointedBy: { id: 'u9', fullName: 'ليلى', fullNameEn: null },
  appointedAt: '2026-04-07T09:00:00Z',
  branchHasManager: true,
  userIsActive: true,
};
const omar = { ...huda, id: 'w2', user: { id: 'u2', fullName: 'عمر', fullNameEn: 'Omar' } };

/** Opens the page as somebody with this role in Riyadh. */
async function open(systemKey = 'branch_manager') {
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
          isAuthenticated: () => false,
          permissions: () => new Set(),
          hasPermission: () => false,
          hasPermissionAny: () => false,
        },
      },
    ],
  });
  TestBed.inject(BranchContextService).replace({
    userId: 'me',
    branches: [{ ...riyadh, roles: [{ id: 'r', nameAr: '', nameEn: '', systemKey }] }],
    activeBranchId: 'ruh',
  });
  const harness = await RouterTestingHarness.create();
  await TestBed.inject(Router).navigateByUrl(PAGE);
  const http = TestBed.inject(HttpTestingController);
  const el = harness.fixture.nativeElement as HTMLElement;
  const settle = async () => {
    harness.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  };
  await settle();
  const answer = async (list: object[]) => {
    http.expectOne(LIST).flush(list);
    await settle();
  };
  /** Without the one that says there is nothing. */
  const rows = () =>
    [...el.querySelectorAll<HTMLElement>('tr.mat-mdc-row')].filter((r) => r.querySelector('bdi'));
  const press = async (within: ParentNode, text: string) => {
    [...within.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
    await settle();
  };
  /** The dialog is loaded when it is first opened. */
  const decline = async (reason: string) => {
    await press(rows()[0], 'identity.appointments.decline');
    const dialog = () => document.querySelector('app-reason-dialog');
    await vi.waitFor(() => expect(dialog()).toBeTruthy());
    await settle();
    const text = dialog()!.querySelector('textarea')!;
    text.value = reason;
    text.dispatchEvent(new Event('input'));
    await press(dialog()!, 'identity.appointments.decline');
  };
  return { http, el, settle, answer, rows, press, decline };
}

const said = () =>
  TestBed.inject(NotificationService)
    .notifications()
    .map((n) => n.messageKey);
const GONE = 'identity.errors.identity.supervisor_appointments.not_found';
const notFound = { status: 404, statusText: 'Not Found' };

describe('the waiting appointments of a Branch Manager', () => {
  afterEach(() => {
    localStorage.clear();
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  it('say who is to be Supervisor, in which branch, by whom and when', async () => {
    const { answer, rows } = await open();
    await answer([huda, omar]);
    expect(rows()).toHaveLength(2);
    expect([...rows()[0].querySelectorAll('bdi')].map((b) => b.textContent!.trim())).toEqual([
      ...['هدى', 'الرياض', 'ليلى', '07/04/2026'],
    ]);
  });

  it('are approved with one click, and the list is read again', async () => {
    const { http, answer, rows, press, settle } = await open();
    await answer([huda, omar]);
    await press(rows()[0], 'identity.appointments.approve');
    const sent = http.expectOne((r) => r.method === 'POST');
    expect(sent.request.url).toBe(`${LIST}/w1/approve`);
    sent.flush(null);
    await settle();
    await answer([omar]);
    expect(rows()).toHaveLength(1);
    expect(said()).toEqual(['identity.appointments.approved']);
  });

  it('are declined with a reason, and not without one', async () => {
    const { http, answer, rows, decline, press, settle } = await open();
    await answer([huda]);
    await decline('   ');
    http.expectNone((r) => r.method === 'POST');
    const dialog = document.querySelector('app-reason-dialog')!;
    const text = dialog.querySelector('textarea')!;
    text.value = ' لدينا مشرف ';
    text.dispatchEvent(new Event('input'));
    await press(dialog, 'identity.appointments.decline');
    const sent = http.expectOne((r) => r.method === 'POST');
    expect(sent.request.url).toBe(`${LIST}/w1/decline`);
    expect(sent.request.body).toEqual({ reason: 'لدينا مشرف' });
    sent.flush(null);
    await vi.waitFor(() => expect(said()).toEqual(['identity.appointments.declined']));
    await settle();
    await answer([]);
    expect(rows()).toHaveLength(0);
  });

  it.each(['approve', 'decline'])(
    'say so when somebody else was first, and are read again: %s',
    async (action) => {
      const { http, el, answer, rows, press, decline, settle } = await open();
      await answer([huda, omar]);
      if (action === 'approve') await press(rows()[0], 'identity.appointments.approve');
      else await decline('لدينا مشرف');
      http
        .expectOne((r) => r.method === 'POST')
        .flush({ code: 'identity.supervisor_appointments.not_found' }, notFound);
      await vi.waitFor(async () => {
        await settle();
        expect(el.querySelector('[role=alert]')?.textContent).toContain(GONE);
      });
      await answer([omar]);
      expect(rows()).toHaveLength(1);
      expect(said()).toEqual([]);
      expect(el.querySelector('[role=alert]')!.textContent).toContain(GONE);
    },
  );

  it('say why one cannot be approved now, and stay', async () => {
    const { http, el, answer, rows, press, settle } = await open();
    await answer([huda]);
    await press(rows()[0], 'identity.appointments.approve');
    http
      .expectOne((r) => r.method === 'POST')
      .flush({ code: 'identity.access.role_inactive' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'identity.errors.identity.access.role_inactive',
    );
    expect(rows()).toHaveLength(1);
  });

  it('say whose account is deactivated, also when that is learnt from the approval', async () => {
    const { http, el, answer, rows, press, settle } = await open();
    await answer([huda, omar]);
    expect(el.textContent).not.toContain('identity.appointments.userInactive');
    await press(rows()[0], 'identity.appointments.approve');
    http
      .expectOne((r) => r.method === 'POST')
      .flush(
        { code: 'identity.supervisor_appointments.user_inactive' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    await answer([{ ...huda, userIsActive: false }, omar]);
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'identity.errors.identity.supervisor_appointments.user_inactive',
    );
    const inactive = rows().map((r) => r.textContent!.includes('appointments.userInactive'));
    expect(inactive).toEqual([true, false]);
    expect(said()).toEqual([]);
  });

  it('say when there is none, and can be tried again when they could not be read', async () => {
    const { http, el, answer, press, settle } = await open();
    http.expectOne(LIST).flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(el.textContent).toContain('common.loadFailed');
    expect(el.textContent).not.toContain('identity.appointments.empty');
    await press(el, 'common.retry');
    await answer([]);
    expect(el.textContent).toContain('identity.appointments.empty');
  });

  it('are not for somebody who manages no branch', async () => {
    const { http, el } = await open('academic_coordinator');
    expect(el.textContent).toContain('forbidden');
    http.expectNone(LIST);
  });
});
