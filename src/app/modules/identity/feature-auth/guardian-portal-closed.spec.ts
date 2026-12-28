import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  GUARDIAN_PORTAL_CLOSED_PATH,
  LanguageService,
  MyBranch,
  NotificationService,
  Portal,
  authGuard,
  portalGuard,
  provideHttp,
  provideTheme,
} from '@core';
import { unsavedChangesGuard } from '@shared';
import { GuardianPortalClosed } from './guardian-portal-closed';
import { SignIn } from './sign-in/sign-in';

const API = '/api/v1/identity';
const NOTICE = '/api/v1/configuration/guardian-portal/notice';
const CLOSED = { code: 'identity.guardian_portal.closed' };
const REFUSED = { status: 403, statusText: 'Forbidden' };
const TITLE = 'identity.guardianPortalClosed.title';

@Component({ selector: 'app-test-children', template: 'the children' })
class Children {
  hasUnsavedChanges = () => true;
}
@Component({ selector: 'app-test-home', template: 'the staff home' })
class Home {}

const branch = (id: string, systemKey: string): MyBranch => ({
  id,
  code: id,
  nameAr: id,
  nameEn: id,
  isActive: true,
  roles: [{ id: systemKey, nameAr: '', nameEn: '', systemKey }],
});

describe('while the Guardian portal is closed', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let router: Router;
  let harness: RouterTestingHarness;
  let language: 'ar' | 'en';

  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();
  };
  const page = () => (harness.fixture.nativeElement as HTMLElement).textContent!;
  const element = () => harness.fixture.nativeElement as HTMLElement;
  const status = () => element().querySelector('[role=status]')!.textContent!.trim();
  const button = (text: string) =>
    [
      ...(harness.fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button, a'),
    ].find((b) => b.textContent!.includes(text))!;
  const asked = (url: string, portal?: Portal) =>
    http.expectOne(
      (r) => r.url === `${API}/${url}` && (!portal || r.params.get('portal') === portal),
    );
  const session = () => ({
    accessToken: 't',
    expiresAt: new Date(Date.now() + 900_000).toISOString(),
    user: { id: 'u1', fullName: 'Khaled', email: 'k@parents.test', mustChangePassword: false },
  });

  /** The branches and permissions of a portal, which holds one permission of its own name. */
  async function answerAccess(portal: Portal, portals: Portal[]): Promise<void> {
    await settle();
    asked('me/branches', portal).flush([branch('b1', portal)]);
    await settle();
    asked('me/permissions', portal).flush({
      branchId: 'b1',
      permissions: [portal],
      isGuardian: portals.includes('guardian'),
      portal,
      portals,
    });
    await settle();
  }

  /** As the app starts for somebody who is not signed in. */
  async function startSignedOut(url: string): Promise<void> {
    const restored = auth.restore();
    asked('auth/refresh').flush(null, { status: 401, statusText: 'x' });
    await restored;
    await harness.navigateByUrl(url);
  }

  async function start(portals: Portal[], portal: Portal): Promise<void> {
    localStorage.setItem('masara.portal.u1', portal);
    const restored = auth.restore();
    asked('auth/refresh').flush(session());
    await answerAccess(portal, portals);
    await restored;
  }

  async function notice(noteAr: string | null = null, noteEn: string | null = null) {
    await settle();
    http.expectOne(NOTICE).flush({ isClosed: true, noteAr, noteEn });
    await settle();
  }

  beforeEach(async () => {
    localStorage.clear();
    language = 'en';
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([
          { path: 'auth/sign-in', component: SignIn },
          { path: GUARDIAN_PORTAL_CLOSED_PATH.slice(1), component: GuardianPortalClosed },
          {
            path: '',
            canMatch: [authGuard],
            children: [
              { path: '', pathMatch: 'full', component: Home },
              {
                path: 'my-children',
                canMatch: [portalGuard('guardian')],
                // Never asked about here: nothing of the portal may wait on the screen for an answer.
                canDeactivate: [unsavedChangesGuard],
                component: Children,
              },
            ],
          },
        ]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: LanguageService, useValue: { code: () => language, dir: () => 'ltr' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => localStorage.clear());

  it('a guardian who signs in is told so, with the note, and not that something went wrong', async () => {
    await startSignedOut('/auth/sign-in');
    const type = (id: string, value: string) => {
      const input = harness.fixture.nativeElement.querySelector(id) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    type('#email', 'k@parents.test');
    type('#password', 'x');
    (harness.fixture.nativeElement.querySelector('button[type=submit]') as HTMLElement).click();
    asked('auth/login').flush(CLOSED, REFUSED);
    await notice('نعود يوم الأحد', '<b>Back</b> on Sunday');

    expect(router.url).toBe(GUARDIAN_PORTAL_CLOSED_PATH);
    expect(page()).toContain(TITLE);
    expect(document.activeElement).toBe(element().querySelector('h1'));
    expect(page()).toContain('identity.guardianPortalClosed.note');
    // Plain text: what looks like HTML is shown as it was typed.
    expect(page()).toContain('<b>Back</b> on Sunday');
    expect(page()).not.toContain('الأحد');
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('a guardian who asks for a code is told so too', async () => {
    await startSignedOut('/auth/sign-in');
    auth.requestSignInCode('0500000000').subscribe({ error: () => undefined });
    asked('auth/login/phone/code').flush(CLOSED, REFUSED);
    await notice();
    expect(page()).toContain(TITLE);
  });

  it('shows the note of the other language when only that one was typed', async () => {
    await harness.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
    await notice('نعود يوم الأحد', null);
    expect(page()).toContain('نعود يوم الأحد');
  });

  it('shows the Arabic note to who reads Arabic', async () => {
    language = 'ar';
    await harness.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
    await notice('نعود يوم الأحد', 'Back on Sunday');
    expect(page()).toContain('نعود يوم الأحد');
    expect(page()).not.toContain('Back on Sunday');
  });

  it('says so when trying again brings no answer, and has no label without a note', async () => {
    await harness.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
    await notice();
    expect(element().querySelector('.note')).toBeNull();
    button('identity.guardianPortalClosed.tryAgain').click();
    http.expectOne(NOTICE).flush(null, { status: 503, statusText: 'x' });
    await settle();
    expect(status()).toBe('errors.unavailable');
  });

  it('a guardian signs out there, which ends the session that waits in the browser', async () => {
    const restored = auth.restore();
    asked('auth/refresh').flush(CLOSED, REFUSED);
    await restored;
    await harness.navigateByUrl('/my-children');
    await notice();

    button('layout.signOut').click();
    const logout = asked('auth/logout');
    // The cookie names the session: there is no access token any more.
    expect(logout.request.withCredentials).toBe(true);
    logout.flush(null);
    await settle();
    expect(router.url).toBe('/auth/sign-in');

    // The next one on this computer: nothing brings the guardian back, nor to the closed page.
    await harness.navigateByUrl('/my-children');
    expect(router.url).toContain('/auth/sign-in');
  });

  it('staff who are guardians, and chose the Guardian portal last, start in the Staff portal with one line about it', async () => {
    localStorage.setItem('masara.portal.u1', 'guardian');
    const restored = auth.restore();
    asked('auth/refresh').flush(session());
    await settle();
    asked('me/branches', 'guardian').flush(CLOSED, REFUSED);
    await answerAccess('staff', ['staff', 'guardian']);
    await restored;
    await harness.navigateByUrl('/');

    expect(page()).toContain('the staff home');
    const told = TestBed.inject(NotificationService).notifications();
    expect(told.map((n) => n.messageKey)).toEqual(['auth.guardianPortalClosed']);
    expect(localStorage.getItem('masara.portal.u1')).toBe('guardian');

    // A page of the closed portal, by its address.
    const opened = router.navigateByUrl('/my-children');
    await settle();
    asked('me/branches', 'guardian').flush(CLOSED, REFUSED);
    await opened;
    await notice();
    expect(router.url).toBe(GUARDIAN_PORTAL_CLOSED_PATH);
    expect(page()).toContain(TITLE);
  });

  it('a refusal in the Staff portal moves nobody', async () => {
    await start(['staff', 'guardian'], 'staff');
    await harness.navigateByUrl('/');
    await auth.leaveGuardianPortal();
    await settle();
    expect(page()).toContain('the staff home');
    http.verify();
  });

  it('still says that it is closed when the note cannot be read', async () => {
    await harness.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
    http.expectOne(NOTICE).flush(null, { status: 503, statusText: 'x' });
    await settle();
    expect(page()).toContain(TITLE);
  });

  it('nothing of the portal stays on the screen of a guardian who is signed in', async () => {
    await start(['guardian'], 'guardian');
    await harness.navigateByUrl('/my-children');
    expect(page()).toContain('the children');

    // Any request at all, such as that of the bell.
    void auth.loadAccess();
    asked('me/branches', 'guardian').flush(CLOSED, REFUSED);
    await settle();
    // They hold no other portal.
    asked('me/branches', 'staff').flush(CLOSED, REFUSED);
    await notice();

    expect(page()).toContain(TITLE);
    expect(page()).not.toContain('the children');
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.permissions().size).toBe(0);
  });

  it('a refused refresh leads there, and not to "your session has ended"', async () => {
    await start(['guardian'], 'guardian');
    await harness.navigateByUrl('/my-children');
    void auth.loadAccess();
    asked('me/branches').flush(null, { status: 401, statusText: 'x' });
    asked('auth/refresh').flush(CLOSED, REFUSED);
    await settle();
    asked('me/branches', 'staff').flush(CLOSED, REFUSED);
    await notice();
    expect(router.url).toBe(GUARDIAN_PORTAL_CLOSED_PATH);
  });

  it('a page that is loaded again leads there, and trying again brings the session back once it is open', async () => {
    const restored = auth.restore();
    asked('auth/refresh').flush(CLOSED, REFUSED);
    await restored;
    await harness.navigateByUrl('/my-children');
    await notice();
    expect(page()).toContain(TITLE);

    expect(status()).toBe('');
    button('identity.guardianPortalClosed.tryAgain').click();
    await notice();
    expect(page()).toContain(TITLE);
    expect(status()).toBe('identity.guardianPortalClosed.stillClosed');

    localStorage.setItem('masara.portal.u1', 'guardian');
    button('identity.guardianPortalClosed.tryAgain').click();
    http.expectOne(NOTICE).flush({ isClosed: false, noteAr: null, noteEn: null });
    await settle();
    asked('auth/refresh').flush(session());
    await answerAccess('guardian', ['guardian']);
    await settle();
    expect(router.url).toBe('/');
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('someone who is staff too goes on in the Staff portal, and finds their choice as it was', async () => {
    localStorage.setItem('masara.portal.u1', 'guardian');
    await start(['staff', 'guardian'], 'guardian');
    await harness.navigateByUrl('/my-children');

    void auth.loadAccess();
    asked('me/branches', 'guardian').flush(CLOSED, REFUSED);
    await settle();
    await answerAccess('staff', ['staff', 'guardian']);
    await notice();

    expect(page()).toContain(TITLE);
    expect(auth.portal()).toBe('staff');
    expect(localStorage.getItem('masara.portal.u1')).toBe('guardian');
    button('identity.guardianPortalClosed.staffPortal').click();
    await settle();
    expect(page()).toContain('the staff home');
  });

  it('a page of the Guardian portal leads staff there, and they stay in the Staff portal', async () => {
    await start(['staff', 'guardian'], 'staff');
    await harness.navigateByUrl('/');
    const opened = router.navigateByUrl('/my-children');
    await settle();
    asked('me/branches', 'guardian').flush(CLOSED, REFUSED);
    await opened;
    await notice();

    expect(page()).toContain(TITLE);
    expect(auth.portal()).toBe('staff');
    expect([...auth.permissions()]).toEqual(['staff']);
  });
});
