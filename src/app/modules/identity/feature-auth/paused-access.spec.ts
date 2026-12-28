import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, NotificationService, provideHttp, provideTheme } from '@core';
import { ResetPassword } from './reset-password';
import { SignIn } from './sign-in/sign-in';

const PAUSED = 'identity.signIn.errors.guardianAccessPaused';
const AUTH = '/api/v1/identity/auth';
const refused = { status: 401, statusText: 'Unauthorized' };
const tick = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('a guardian whose access is paused', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function open<T>(component: Type<T>, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  /** The app starts with the cookie of a session that was there. */
  async function restore(code: string) {
    const restored = TestBed.inject(AuthService).restore();
    await tick();
    http.expectOne(`${AUTH}/refresh`).flush({ code }, refused);
    await restored;
  }

  it('is told so on the sign-in page when the session does not go on', async () => {
    await restore('auth.guardian_access_paused');
    expect(open(SignIn).el.textContent).toContain(PAUSED);
  });

  it('is not named to somebody whose session just ended', async () => {
    await restore('auth.session_expired');
    expect(open(SignIn).el.textContent).not.toContain(PAUSED);
  });

  it('is not told that the session ended, when it stops while they work', async () => {
    const auth = TestBed.inject(AuthService);
    const signedIn = new Promise<void>((resolve) => {
      auth.signInWithPhone('0500000000', 'x').subscribe(() => resolve());
    });
    http.expectOne(`${AUTH}/login/phone`).flush({
      accessToken: 't',
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      // Nothing more is asked for one who has to change the password first.
      user: { id: 'u1', fullName: 'Khaled', email: 'k@b.c', mustChangePassword: true },
    });
    await signedIn;
    expect(auth.isAuthenticated()).toBe(true);

    auth.refresh().subscribe({ error: () => auth.endSession() });
    await tick();
    http.expectOne(`${AUTH}/refresh`).flush({ code: 'auth.guardian_access_paused' }, refused);
    await tick();

    expect(TestBed.inject(Router).url).toContain('/auth/sign-in');
    expect(open(SignIn).el.textContent).toContain(PAUSED);
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });

  it('is told so when they set a password from a link', async () => {
    const { fixture, el } = open(ResetPassword, { token: 'from-the-link', purpose: 'invite' });
    for (const id of ['newPassword', 'confirm']) {
      const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = 'Father#2026-pass';
      input.dispatchEvent(new Event('input'));
    }
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http
      .expectOne(`${AUTH}/reset-password`)
      .flush({ code: 'auth.guardian_access_paused' }, refused);
    fixture.detectChanges();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(PAUSED);
  });
});
