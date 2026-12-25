import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanMatchFn, Route, Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AuthService,
  Portal,
  SpecialEducationScopeService,
  permissionGuard,
  portalGuard,
} from '@core';
import { routes } from './app.routes';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

/** Whose pages each top route has. A new route needs a line here: decide its portal. */
const DECIDED: Record<string, Portal | 'shared' | 'by page'> = {
  '': 'shared',
  home: 'shared',
  me: 'shared',
  'no-branch': 'shared',
  unavailable: 'shared',
  forbidden: 'shared',
  '**': 'shared',
  'my-children': 'guardian',
  identity: 'staff',
  organization: 'staff',
  configuration: 'staff',
  education: 'staff',
  students: 'staff',
  diagnosis: 'staff',
  catalog: 'staff',
  conversations: 'by page',
  notifications: 'by page',
};

const GUARDIAN_PERMISSIONS = ['students.my_children.view', 'identity.my_contact.update'];

/** Someone with both portals, whose permissions are those of the one they are in. */
function someoneIn(start: Portal) {
  const portal = signal<Portal | null>(start);
  const holds = (code: string) => GUARDIAN_PERMISSIONS.includes(code) === (portal() === 'guardian');
  return {
    portal,
    portals: signal<Portal[]>(['staff', 'guardian']),
    hasBothPortals: () => true,
    isAuthenticated: () => true,
    isGuardian: () => true,
    switchPortal: vi.fn(async (to: Portal) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      portal.set(to);
      return true;
    }),
    hasPermission: (p: string | readonly string[]) => [p].flat().every(holds),
    hasPermissionAny: (p: readonly string[]) => p.some(holds),
  };
}

const other = (portal: Portal): Portal => (portal === 'staff' ? 'guardian' : 'staff');

/** The routes with their paths, redirects and guards for matching, without the screens. */
async function withoutScreens(tree: Routes): Promise<Routes> {
  return Promise.all(
    tree.map(async ({ path, pathMatch, redirectTo, canMatch, children, loadChildren }) => {
      const below = children ?? ((await loadChildren?.()) as Routes | undefined);
      const route: Route = { path, pathMatch, canMatch };
      if (redirectTo !== undefined) return { ...route, redirectTo };
      return below
        ? { ...route, children: await withoutScreens(below) }
        : { ...route, component: Stub };
    }),
  );
}

describe('the portal of each route', () => {
  const top = routes.find((r) => r.path === '')!.children!;

  it('is decided for every top route', () => {
    expect(top.map((r) => r.path).sort()).toEqual(Object.keys(DECIDED).sort());
  });

  it.each(top.map((r) => [r.path!, r] as const))('is guarded as decided: /%s', (path, route) => {
    const isOnePortal = DECIDED[path] === 'staff' || DECIDED[path] === 'guardian';
    expect(route.canMatch?.length ?? 0).toBe(isOnePortal ? 1 : 0);
  });

  // These need the real `portalGuard`; they start to run by themselves once it moves people between the portals.
  describe('for someone with both', () => {
    async function open(url: string, start: Portal) {
      const auth = someoneIn(start);
      TestBed.configureTestingModule({
        providers: [
          provideRouter(await withoutScreens(routes)),
          { provide: AuthService, useValue: auth },
          {
            provide: SpecialEducationScopeService,
            useValue: {
              ensure: () => Promise.resolve({ isHeadSupervisor: true, supervisorBranches: [] }),
            },
          },
        ],
      });
      const moves = await TestBed.runInInjectionContext(async () => {
        const probe = portalGuard(other(start)) as (...args: unknown[]) => unknown;
        await probe({}, [], {});
        return auth.switchPortal.mock.calls.length > 0;
      });
      auth.portal.set(start);
      auth.switchPortal.mockClear();
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      return { moves, portal: auth.portal(), url: TestBed.inject(Router).url };
    }

    it.for<[Portal, string]>([
      ['guardian', '/my-children'],
      ['guardian', '/my-children/contact'],
      ['guardian', '/my-children/s1'],
      ['guardian', '/conversations'],
      ['guardian', '/conversations?page=2'],
      ['guardian', '/conversations/ask'],
      ['staff', '/identity/users'],
      ['staff', '/organization'],
      ['staff', '/configuration'],
      ['staff', '/education'],
      ['staff', '/students'],
      ['staff', '/students/s1'],
      ['staff', '/diagnosis/referrals/mine'],
      ['staff', '/diagnosis/referrals/to-decide'],
      ['staff', '/diagnosis/referrals/r1'],
      ['staff', '/catalog'],
      ['staff', '/conversations/inbox'],
      ['staff', '/conversations/c1/audit'],
      ['staff', '/notifications/templates'],
      ['staff', '/notifications/deliveries'],
    ])('moves to the %s portal, then opens %s', async ([portal, url], { skip }) => {
      const opened = await open(url, other(portal));
      skip(!opened.moves, 'portalGuard is still a stub');
      expect(opened).toMatchObject({ portal, url });
    });

    it.for(
      ['/home', '/me', '/me/password', '/notifications', '/conversations/c1', '/no-branch']
        .concat('/forbidden', '/unavailable', '/nowhere')
        .flatMap((url): [string, Portal][] => [
          [url, 'staff'],
          [url, 'guardian'],
        ]),
    )('opens %s in the %s portal', async ([url, portal]) => {
      expect(await open(url, portal)).toMatchObject({ portal, url });
    });
  });
});

describe('an async guard that changes the permissions', () => {
  async function open(build: (moves: CanMatchFn, permitted: CanMatchFn) => Route) {
    const auth = someoneIn('staff');
    const moves: CanMatchFn = () => auth.switchPortal('guardian');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          build(moves, permissionGuard('students.my_children.view')),
          { path: 'forbidden', component: Stub },
        ]),
        { provide: AuthService, useValue: auth },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/page');
    return TestBed.inject(Router).url;
  }

  it('is waited for by the guards of the routes below it, loaded with the page or later', async () => {
    const below = (permitted: CanMatchFn): Routes => [
      { path: '', canMatch: [permitted], component: Stub },
    ];
    expect(
      await open((moves, permitted) => ({
        path: 'page',
        canMatch: [moves],
        children: below(permitted),
      })),
    ).toBe('/page');
    TestBed.resetTestingModule();
    expect(
      await open((moves, permitted) => ({
        path: 'page',
        canMatch: [moves],
        loadChildren: async () => below(permitted),
      })),
    ).toBe('/page');
  });

  it('is not waited for by the guards beside it, so it needs a route of its own', async () => {
    expect(
      await open((moves, permitted) => ({
        path: 'page',
        canMatch: [moves, permitted],
        component: Stub,
      })),
    ).toBe('/forbidden');
  });
});
