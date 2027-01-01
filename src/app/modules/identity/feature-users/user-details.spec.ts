import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { expectFocusNotNowOn, expectFocusOn } from '@shared/testing';
import { SessionItem, UserDetails } from '../data-access/models';
import { P } from '../data-access/permissions';
import { identityRoutes } from '../identity.routes';

const USER = '/api/v1/identity/users/u1';
const user = {
  id: 'u1',
  fullName: 'هدى',
  email: 'huda@example.test',
  phoneNumber: null,
  preferredLanguage: 'ar',
  isActive: true,
  emailConfirmed: true,
  invitationPending: false,
  mustChangePassword: false,
  isLockedOut: false,
  hasProfileImage: false,
  lastSignInAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  deactivatedAt: null,
  version: 1,
  profile: {} as UserDetails['profile'],
} satisfies UserDetails;
const session = (id: string): SessionItem => ({
  id,
  createdAt: '2026-01-01T00:00:00Z',
  lastSeenAt: '2026-01-02T00:00:00Z',
  expiresAt: '2026-02-01T00:00:00Z',
  ipAddress: id,
  userAgent: null,
  isCurrent: false,
});

describe('the focus on the page of a user', () => {
  async function open() {
    const granted = new Set<string>([
      P.usersView,
      P.usersUpdate,
      P.usersActivate,
      P.sessionsManage,
    ]);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [{ path: 'identity', children: identityRoutes }],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        // A dialog is gone at once, so that it does not take the focus late.
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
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
    await TestBed.inject(Router).navigateByUrl('/identity/users/u1');
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      harness.detectChanges();
      await new Promise((resolve) => setTimeout(resolve));
      harness.detectChanges();
    };
    const press = async (text: string, within: ParentNode = harness.fixture.nativeElement) => {
      const button = [...within.querySelectorAll<HTMLElement>('button, [role="tab"]')].find((b) =>
        b.textContent.includes(text),
      )!;
      button.focus();
      button.click();
      await settle();
    };
    const answer = async (change: Partial<UserDetails> = {}) => {
      http.expectOne(USER).flush({ ...user, ...change });
      await settle();
    };
    await settle();
    await answer();
    return {
      el: harness.fixture.nativeElement as HTMLElement,
      http,
      answer,
      press,
      settle,
      /** Answers the question that is open with the words of this button. */
      agree: async (text: string) => {
        await press(text, document.querySelector('app-confirm-dialog')!);
        await vi.waitFor(() => expect(document.querySelector('app-confirm-dialog')).toBeNull());
        await settle();
      },
      sessions: async (...ids: string[]) => {
        http.expectOne(`${USER}/sessions`).flush(ids.map(session));
        await settle();
      },
    };
  }

  it('goes from "Deactivate" to "Activate" and back', async () => {
    const { http, answer, press, agree, sessions } = await open();
    await press('identity.users.deactivate');
    await agree('identity.users.deactivate');
    http.expectOne(`${USER}/deactivate`).flush(null);
    await answer({ isActive: false });
    await sessions();
    expectFocusOn('identity.users.activate');
    await press('identity.users.activate');
    await agree('identity.users.activate');
    http.expectOne(`${USER}/activate`).flush(null);
    await answer();
    await sessions();
    expectFocusOn('identity.users.deactivate');
  });

  it('stays on "Actions" when the access is taken back in its menu', async () => {
    const { http, answer, press, agree, sessions } = await open();
    await press('common.actions');
    await press('identity.users.revokeAccess', document.querySelector('.mat-mdc-menu-panel')!);
    await agree('common.confirm');
    http.expectOne(`${USER}/revoke-access`).flush(null);
    await answer();
    await sessions();
    expectFocusOn('common.actions');
  });

  it('stays on "Save" once the details are saved', async () => {
    const { el, http, press, settle } = await open();
    const email = el.querySelector<HTMLInputElement>('#email')!;
    email.value = 'huda2@example.test';
    email.dispatchEvent(new Event('input'));
    await settle();
    await press('common.save');
    http.expectOne({ method: 'PUT', url: USER }).flush({ ...user, version: 2 });
    await settle();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
  });

  it('goes to the next session when one is ended, and after the last one to the title', async () => {
    const { http, press, agree, sessions } = await open();
    await press('identity.users.sessions');
    await sessions('10.0.0.1', '10.0.0.2');
    await press('identity.sessions.end');
    await agree('common.confirm');
    http.expectOne(`${USER}/sessions/10.0.0.1`).flush(null);
    await vi.waitFor(() => sessions('10.0.0.2'));
    expect(expectFocusOn('identity.sessions.end').closest('tr')!.textContent).toContain('10.0.0.2');
    await press('identity.sessions.end');
    await agree('common.confirm');
    http.expectOne(`${USER}/sessions/10.0.0.2`).flush(null);
    await vi.waitFor(() => sessions());
    expect(expectFocusOn('هدى').tagName).toBe('H1');
  });
});
