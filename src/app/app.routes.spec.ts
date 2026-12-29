import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanMatchFn, Route, Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService, Portal, SpecialEducationScopeService, permissionGuard } from '@core';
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
  'my-children/:studentId/diagnosis': 'guardian',
  // It only leads to the one below, which has the guard.
  'my-children/:studentId/iep/reports/:reportId': 'shared',
  'my-children/:studentId/iep': 'guardian',
  'my-children/:studentId/week': 'guardian',
  'my-children/:studentId/reports/:reportId': 'guardian',
  'my-children': 'guardian',
  identity: 'staff',
  organization: 'staff',
  configuration: 'staff',
  education: 'staff',
  students: 'staff',
  diagnosis: 'staff',
  iep: 'staff',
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
      return 'switched' as const;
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
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      return { portal: auth.portal(), url: TestBed.inject(Router).url };
    }

    it.for<[Portal, string]>([
      ['guardian', '/my-children'],
      ['guardian', '/my-children/contact'],
      ['guardian', '/my-children/s1'],
      ['guardian', '/my-children/s1/diagnosis'],
      ['guardian', '/my-children/s1/diagnosis/e1'],
      ['guardian', '/my-children/s1/iep'],
      ['guardian', '/my-children/s1/iep?term=t1'],
      ['guardian', '/my-children/s1/week?week=2026-04-05'],
      ['guardian', '/my-children/s1/reports/r1'],
      ['guardian', '/my-children/s1/reports/r1?skill=2'],
      ['guardian', '/my-children/s1/reports/r1/print'],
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
      ['staff', '/diagnosis/students/s1'],
      ['staff', '/diagnosis/my-students'],
      ['staff', '/diagnosis/educational-diagnoses/e1'],
      ['staff', '/iep/ieps/i1/print'],
      ['staff', '/iep/reports/r1'],
      ['staff', '/catalog'],
      ['staff', '/conversations/inbox'],
      ['staff', '/conversations/added'],
      ['staff', '/conversations/new'],
      ['staff', '/conversations/activity-request'],
      ['staff', '/conversations/c1/audit'],
      ['staff', '/notifications/templates'],
      ['staff', '/notifications/deliveries'],
    ])('moves to the %s portal, then opens %s', async ([portal, url]) => {
      expect(await open(url, other(portal))).toEqual({ portal, url });
    });

    it('leads from the address in a message about a report to its page', async () => {
      const { portal, url } = await open('/my-children/s1/iep/reports/r1', 'staff');
      expect({ portal, url }).toEqual({ portal: 'guardian', url: '/my-children/s1/reports/r1' });
    });

    it.for(
      ['/home', '/me', '/me/password', '/notifications', '/conversations/c1', '/no-branch']
        .concat('/forbidden', '/unavailable', '/nowhere')
        .concat('/conversations/report-discussion?reportId=r1')
        .flatMap((url): [string, Portal][] => [
          [url, 'staff'],
          [url, 'guardian'],
        ]),
    )('opens %s in the %s portal', async ([url, portal]) => {
      expect(await open(url, portal)).toEqual({ portal, url });
    });
  });
});

describe('an async guard that changes the permissions', () => {
  async function open(build: (moves: CanMatchFn, permitted: CanMatchFn) => Route) {
    const auth = someoneIn('staff');
    const moves: CanMatchFn = async () => (await auth.switchPortal('guardian')) === 'switched';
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
