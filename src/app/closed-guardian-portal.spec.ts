import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  GUARDIAN_PORTAL_CLOSED_PATH,
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { conversationsRoutes } from '@modules/conversations/conversations.routes';

@Component({ selector: 'app-test-closed', template: 'closed' })
class Closed {}

const person = { userId: 'u9', fullName: 'خالد', fullNameEn: 'Khaled' };
const CONVERSATION = {
  id: 'c1',
  kind: 'Question',
  student: { id: 's1', fullNameAr: 'سالم', fullNameEn: 'Salem' },
  branchId: 'b1',
  title: 'Homework help',
  status: 'WaitingForSupervisor',
  openedBy: person,
  openedAt: '2026-12-20T07:00:00Z',
  messages: [
    {
      id: 'm1',
      author: person,
      authorRole: 'Guardian',
      text: 'How can I help at home?',
      sentAt: '2026-12-20T07:00:00Z',
      state: 'Normal',
      editedAt: null,
      attachments: [],
    },
  ],
  canWrite: true,
  canHideMessages: false,
  canReadAudit: false,
  canManageMembers: false,
  canActOnHistory: false,
  isHidden: false,
  members: null,
  lines: [],
};

/** The page, the interceptors and the session together: what one of them does with a refusal shows in the others. */
describe('a conversation, for a Supervisor who is a guardian of the student', () => {
  it('stays open in the Staff portal while the Guardian portal is closed, and speaks to staff', async () => {
    localStorage.clear();
    // The live connection stays open and says nothing.
    vi.stubGlobal('fetch', () => new Promise(() => undefined));
    Object.assign(globalThis, {
      IntersectionObserver: class {
        observe = () => undefined;
        disconnect = () => undefined;
      },
    });
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, ar: {} },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: GUARDIAN_PORTAL_CLOSED_PATH.slice(1), component: Closed },
            { path: 'conversations', children: conversationsRoutes },
          ],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    const harness = await RouterTestingHarness.create();
    const settle = async () => {
      for (let i = 0; i < 10; i++) await new Promise<void>((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
    };
    // The page is loaded when it is opened, so its first request takes a moment.
    const answer = async (url: string, body: object, status = 200) => {
      const request = await vi.waitFor(() => http.expectOne((r) => r.url === `/api/v1/${url}`));
      request.flush(body, { status, statusText: status === 200 ? 'OK' : 'x' });
    };

    const restored = auth.restore();
    await answer('identity/auth/refresh', {
      accessToken: 't',
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      user: { id: 'u1', fullName: 'Huda', email: 'huda@masara.test', mustChangePassword: false },
    });
    await settle();
    await answer('identity/me/branches', []);
    await settle();
    await answer('identity/me/permissions', {
      branchId: null,
      permissions: ['students.students.view'],
      isGuardian: true,
      portal: 'staff',
      portals: ['staff', 'guardian'],
    });
    await restored;

    void harness.navigateByUrl('/conversations/c1');
    await settle();
    await answer('students/my-children', { code: 'identity.guardian_portal.closed' }, 403);
    await answer('conversations/c1', CONVERSATION);
    await settle();

    const page = (harness.fixture.nativeElement as HTMLElement).textContent!;
    expect(page).toContain('How can I help at home?');
    // Their side is known: the status is worded for staff.
    expect(page).toContain('conversations.status.staff.WaitingForSupervisor');
    expect(auth.portal()).toBe('staff');
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
    vi.unstubAllGlobals();
  });
});
