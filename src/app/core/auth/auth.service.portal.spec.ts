import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchContextService, MyBranch } from '../branch/branch-context.service';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from '../http/auth.interceptor';
import { contextInterceptor } from '../http/context.interceptor';
import { errorInterceptor } from '../http/error.interceptor';
import { LanguageService } from '../i18n/language.service';
import { NavBadgesService } from '../navigation/nav-badges';
import { NotificationService } from '../notifications/notification.service';
import { AuthService } from './auth.service';
import { Portal } from './portal';
import { flushAccess } from './testing';

const BRANCHES = '/api/v1/identity/me/branches';
const PERMISSIONS = '/api/v1/identity/me/permissions';
const CHOICE = 'masara.portal.u1';
const BOTH: Portal[] = ['staff', 'guardian'];

const branch = (id: string, systemKey: string): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr: id,
  nameEn: id,
  isActive: true,
  roles: [{ id: systemKey, nameAr: '', nameEn: '', systemKey }],
});
const STAFF = [branch('ruh', 'teacher'), branch('jed', 'teacher')];
const CHILDREN = [branch('dmm', 'parent')];

describe('AuthService portals', () => {
  let controller: HttpTestingController;
  let auth: AuthService;
  let context: BranchContextService;

  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const session = () => ({
    accessToken: 't',
    expiresAt: new Date(Date.now() + 900_000).toISOString(),
    user: { id: 'u1', fullName: 'Sara', email: 'sara@rais.sa', mustChangePassword: false },
  });
  const answer = (portal: Portal, permission = `${portal}.view`, portals = BOTH) => ({
    branchId: null,
    permissions: [permission],
    isGuardian: portals.includes('guardian'),
    portal,
    portals,
  });
  const asked = (url: string): TestRequest => controller.expectOne((r) => r.url === url);
  const refreshPermissions = () =>
    (auth as unknown as { refreshPermissions(): Promise<void> }).refreshPermissions();

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'auth/sign-in', children: [] },
          { path: 'students', children: [] },
        ]),
        provideHttpClient(
          withInterceptors([authInterceptor, contextInterceptor, errorInterceptor]),
        ),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: LanguageService, useValue: { code: () => 'en' } },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    context = TestBed.inject(BranchContextService);
  });

  afterEach(() => {
    controller.verify();
    localStorage.clear();
  });

  /** Restores a session in `portal`, held together with the other one unless `portals` says otherwise. */
  async function restore(portal: Portal = 'staff', portals = BOTH): Promise<void> {
    const restored = auth.restore();
    controller.expectOne('/api/v1/identity/auth/refresh').flush(session());
    await flushAccess(
      controller,
      portal === 'staff' ? STAFF : CHILDREN,
      [`${portal}.view`],
      portals.includes('guardian'),
      { portal, portals },
    );
    await restored;
  }

  async function answerSwitch(portal: Portal): Promise<void> {
    controller
      .expectOne(`${BRANCHES}?portal=${portal}`)
      .flush(portal === 'staff' ? STAFF : CHILDREN);
    await tick();
    controller.expectOne(`${PERMISSIONS}?portal=${portal}`).flush(answer(portal));
    await tick();
  }

  function expectPortal(portal: Portal): void {
    expect(auth.portal()).toBe(portal);
    expect(context.branches()).toEqual(portal === 'staff' ? STAFF : CHILDREN);
    expect([...auth.permissions()]).toEqual([`${portal}.view`]);
  }

  async function signOut(): Promise<void> {
    const signedOut = auth.signOut();
    controller.expectOne('/api/v1/identity/auth/logout').flush(null);
    await signedOut;
  }

  describe('the portal asked for', () => {
    async function askedOnRestore(): Promise<(string | null)[]> {
      const restored = auth.restore();
      controller.expectOne('/api/v1/identity/auth/refresh').flush(session());
      await tick();
      const branches = asked(BRANCHES);
      branches.flush([]);
      await tick();
      const permissions = asked(PERMISSIONS);
      permissions.flush(answer('staff'));
      await restored;
      return [branches, permissions].map((r) => r.request.params.get('portal'));
    }

    it('is staff without a stored choice, or with an unknown one', async () => {
      expect(await askedOnRestore()).toEqual(['staff', 'staff']);
      localStorage.setItem(CHOICE, 'admin');
      await signOut();
      expect(await askedOnRestore()).toEqual(['staff', 'staff']);
    });

    it('is the stored choice after a reload', async () => {
      localStorage.setItem(CHOICE, 'guardian');
      expect(await askedOnRestore()).toEqual(['guardian', 'guardian']);
    });

    it.each<[string, Portal, Portal, string, () => Promise<unknown>]>([
      ['email', 'staff', 'guardian', 'login', () => firstValueFrom(auth.signIn('a@b.c', 'x'))],
      [
        'phone',
        'guardian',
        'staff',
        'login/phone',
        () => firstValueFrom(auth.signInWithPhone('05', 'x')),
      ],
      [
        'code',
        'guardian',
        'staff',
        'login/phone/verify',
        () => firstValueFrom(auth.signInWithCode('05', '1')),
      ],
    ])('follows the sign-in tab: %s', async (_, portal, before, action, signIn) => {
      localStorage.setItem(CHOICE, before);
      const signedIn = signIn();
      controller.expectOne(`/api/v1/identity/auth/${action}`).flush(session());
      await tick();
      await answerSwitch(portal);
      await signedIn;
      expectPortal(portal);
      expect(localStorage.getItem(CHOICE)).toBe(portal);
    });

    it('stays that of this tab when another tab switches', async () => {
      await restore('staff');
      localStorage.setItem(CHOICE, 'guardian');
      const refreshed = refreshPermissions();
      await answerSwitch('staff');
      await refreshed;
      expectPortal('staff');
    });

    it('is not remembered when the API answered with another one', async () => {
      await restore('guardian', ['guardian']);
      expect(auth.portal()).toBe('guardian');
      expect(auth.hasBothPortals()).toBe(false);
      expect(localStorage.getItem(CHOICE)).toBeNull();
    });
  });

  it('stays in the Guardian portal when a staff role is given meanwhile, and can switch then', async () => {
    localStorage.setItem(CHOICE, 'staff');
    await restore('guardian', ['guardian']);
    const refreshed = refreshPermissions();
    await answerSwitch('guardian');
    await refreshed;
    expectPortal('guardian');
    expect(auth.hasBothPortals()).toBe(true);
  });

  it('tells the permissions in another branch of the same portal, and goes on in the active one', async () => {
    await restore('staff');
    const warn = vi.spyOn(TestBed.inject(NotificationService), 'error');
    const inJeddah = firstValueFrom(auth.permissionsIn('jed'));
    const request = controller.expectOne(`${PERMISSIONS}?portal=staff`);
    expect(request.request.headers.get('X-Branch-Id')).toBe('jed');
    request.flush(answer('staff', 'students.view'));
    expect([...(await inJeddah)]).toEqual(['students.view']);
    expect([...auth.permissions()]).toEqual(['staff.view']);
    expect(context.activeBranchId()).toBe('ruh');

    const failed = firstValueFrom(auth.permissionsIn('jed')).catch((e: { status: number }) => e);
    controller
      .expectOne(`${PERMISSIONS}?portal=staff`)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    expect(await failed).toMatchObject({ status: 503 });
    expect(warn).not.toHaveBeenCalled();
  });

  it('knows no portals from an older API', async () => {
    const restored = auth.restore();
    controller.expectOne('/api/v1/identity/auth/refresh').flush(session());
    await flushAccess(controller, STAFF, ['staff.view']);
    await restored;
    expect(auth.portal()).toBeNull();
    expect(auth.portals()).toEqual([]);
    expect(await auth.switchPortal('guardian')).toBe('failed');
  });

  it('forgets the portals on sign-out and keeps the stored choice', async () => {
    localStorage.setItem(CHOICE, 'guardian');
    await restore('guardian');
    expect(auth.hasBothPortals()).toBe(true);
    await signOut();
    expect(auth.portal()).toBeNull();
    expect(auth.portals()).toEqual([]);
    expect(localStorage.getItem(CHOICE)).toBe('guardian');
  });

  describe('switchPortal', () => {
    it('replaces branches and permissions together, once both are known', async () => {
      await restore();
      const badges = TestBed.inject(NavBadgesService);
      badges.set({ '/students': 3 });
      const switched = auth.switchPortal('guardian');

      controller.expectOne(`${BRANCHES}?portal=guardian`).flush(CHILDREN);
      await tick();
      expectPortal('staff');
      expect(context.activeBranchId()).toBe('ruh');
      const permissions = controller.expectOne(`${PERMISSIONS}?portal=guardian`);
      expect(permissions.request.headers.get('X-Branch-Id')).toBe('dmm');
      permissions.flush(answer('guardian'));

      expect(await switched).toBe('switched');
      expectPortal('guardian');
      expect(context.activeBranchId()).toBe('dmm');
      expect(localStorage.getItem(CHOICE)).toBe('guardian');
      expect(badges.counts().size).toBe(0);
    });

    it('sends no branch when the new portal has no active one', async () => {
      await restore();
      const switched = auth.switchPortal('guardian');
      asked(BRANCHES).flush([branch('dmm', 'parent'), branch('mkk', 'parent')]);
      await tick();
      const permissions = asked(PERMISSIONS);
      expect(permissions.request.headers.has('X-Branch-Id')).toBe(false);
      permissions.flush(answer('guardian'));
      expect(await switched).toBe('switched');
      expect(context.activeBranchId()).toBeNull();
    });

    it('comes back to the branch chosen in the Staff portal', async () => {
      localStorage.setItem('masara.branch.u1', 'jed');
      await restore();
      const there = auth.switchPortal('guardian');
      await answerSwitch('guardian');
      await there;
      const back = auth.switchPortal('staff');
      await answerSwitch('staff');
      expect(await back).toBe('switched');
      expect(context.activeBranchId()).toBe('jed');
    });

    it('asks nothing for the active portal, or for one not held', async () => {
      await restore('staff', ['staff']);
      expect(await auth.switchPortal('staff')).toBe('switched');
      expect(await auth.switchPortal('guardian')).toBe('failed');
      expect(localStorage.getItem(CHOICE)).toBeNull();
    });

    it.each([BRANCHES, PERMISSIONS])('changes nothing when %s fails', async (failing) => {
      await restore();
      const badges = TestBed.inject(NavBadgesService);
      badges.set({ '/students': 3 });
      const switched = auth.switchPortal('guardian');
      if (failing === PERMISSIONS) {
        asked(BRANCHES).flush(CHILDREN);
        await tick();
      }
      asked(failing).flush(null, { status: 503, statusText: 'x' });
      expect(await switched).toBe('failed');
      expectPortal('staff');
      expect(context.activeBranchId()).toBe('ruh');
      expect(localStorage.getItem(CHOICE)).toBeNull();
      expect(badges.counts().size).toBe(1);
    });

    it('leaves one portal when the API answers for the other one: the role is gone', async () => {
      await restore();
      const switched = auth.switchPortal('guardian');
      asked(BRANCHES).flush(STAFF);
      await tick();
      asked(PERMISSIONS).flush(answer('staff', 'staff.view', ['staff']));
      expect(await switched).toBe('failed');
      expectPortal('staff');
      expect(auth.hasBothPortals()).toBe(false);
    });

    it('does not recover the current branch when the API refuses the one of the new portal', async () => {
      await restore();
      const switched = auth.switchPortal('guardian');
      asked(BRANCHES).flush(CHILDREN);
      await tick();
      asked(PERMISSIONS).flush(
        { code: 'identity.scope.branch_not_accessible' },
        { status: 403, statusText: 'x' },
      );
      expect(await switched).toBe('failed');
      expectPortal('staff');
      expect(context.activeBranchId()).toBe('ruh');
    });
  });

  describe('answers that come late', () => {
    /** Switches to the Guardian portal while `old` requests of the Staff portal wait. */
    async function switchMeanwhile(): Promise<void> {
      const switched = auth.switchPortal('guardian');
      await answerSwitch('guardian');
      expect(await switched).toBe('switched');
    }

    it('a timed refresh does not bring the old portal back, whichever request was waiting', async () => {
      await restore();
      const refreshed = refreshPermissions();
      const branches = asked(BRANCHES);
      await switchMeanwhile();
      branches.flush(STAFF);
      await refreshed;
      expectPortal('guardian');

      const back = auth.switchPortal('staff');
      const old = refreshPermissions();
      const [first, second] = controller.match((r) => r.url === BRANCHES);
      second.flush(CHILDREN);
      await tick();
      const permissions = controller.expectOne(`${PERMISSIONS}?portal=guardian`);
      first.flush(STAFF);
      await tick();
      controller.expectOne(`${PERMISSIONS}?portal=staff`).flush(answer('staff'));
      expect(await back).toBe('switched');
      permissions.flush(answer('guardian'));
      await old;
      expectPortal('staff');
    });

    it('a failed reload does not clear the new portal', async () => {
      await restore();
      const loaded = auth.loadAccess();
      const branches = asked(BRANCHES);
      await switchMeanwhile();
      branches.flush(null, { status: 500, statusText: 'x' });
      await loaded;
      expectPortal('guardian');
    });

    it('a branch switch does not, and says it did not happen', async () => {
      await restore();
      const branchSwitched = auth.switchBranch('jed');
      const permissions = asked(PERMISSIONS);
      await switchMeanwhile();
      permissions.flush(answer('staff'));
      expect(await branchSwitched).toBe(false);
      expectPortal('guardian');
      expect(context.activeBranchId()).toBe('dmm');
      expect(localStorage.getItem('masara.branch.u1')).toBe('jed');
    });

    it('a branch recovery does not, and neither warns nor navigates', async () => {
      await restore();
      const warn = vi.spyOn(TestBed.inject(NotificationService), 'warn');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
      const recovered = auth.recoverBranch();
      const branches = asked(BRANCHES);
      await switchMeanwhile();
      branches.flush(STAFF);
      await recovered;
      expectPortal('guardian');
      expect(context.activeBranchId()).toBe('dmm');
      expect(warn).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('two quick switches end in the last one', async () => {
      await restore();
      const away = auth.switchPortal('guardian');
      const branches = asked(BRANCHES);
      expect(await auth.switchPortal('staff')).toBe('switched');
      const again = auth.switchPortal('guardian');
      const secondBranches = asked(BRANCHES);
      expect(await auth.switchPortal('staff')).toBe('switched');
      secondBranches.flush(CHILDREN);
      branches.flush(CHILDREN);
      expect(await away).toBe('dropped');
      expect(await again).toBe('dropped');
      expectPortal('staff');
      expect(localStorage.getItem(CHOICE)).toBeNull();
    });

    it.each(['another page', 'the page already open'])(
      'going to %s gives a switch up, and the same switch can start again',
      async (where) => {
        await restore();
        const router = TestBed.inject(Router);
        if (where === 'the page already open') {
          await router.navigateByUrl('/students');
        }
        const away = auth.switchPortal('guardian');
        const branches = asked(BRANCHES);
        await router.navigateByUrl('/students');
        const again = auth.switchPortal('guardian');
        branches.flush(CHILDREN);
        expect(await away).toBe('dropped');
        expectPortal('staff');
        await answerSwitch('guardian');
        expect(await again).toBe('switched');
        expectPortal('guardian');
      },
    );

    it('shares one load between callers asking for the same portal', async () => {
      await restore();
      const both = Promise.all([auth.switchPortal('guardian'), auth.switchPortal('guardian')]);
      await answerSwitch('guardian');
      expect(await both).toEqual(['switched', 'switched']);
    });

    it.each(['a reload', 'a portal switch'])(
      'signing out during %s restores nothing',
      async (what) => {
        await restore();
        const loading = what === 'a reload' ? auth.loadAccess() : auth.switchPortal('guardian');
        const branches = asked(BRANCHES);
        await signOut();
        branches.flush(CHILDREN);
        await loading;
        expect(context.branches()).toEqual([]);
        expect(context.activeBranchId()).toBeNull();
        expect(auth.permissions().size).toBe(0);
        expect(auth.portal()).toBeNull();
        expect(auth.portals()).toEqual([]);
        expect(localStorage.getItem(CHOICE)).toBeNull();
      },
    );
  });
});
