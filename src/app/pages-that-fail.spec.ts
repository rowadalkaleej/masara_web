import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { Route, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { APP_CONFIG, AuthService, BranchContextService, provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { appConfig } from './app.config';
import { routes } from './app.routes';

/** Somebody who may do everything. */
const everybody = {
  user: signal({ id: 'u1', fullName: 'Sara' }),
  permissions: signal({ has: () => true }),
  permissionsBranchId: signal('b1'),
  portal: signal('staff'),
  portals: signal(['staff', 'guardian']),
  hasBothPortals: () => true,
  isAuthenticated: () => true,
  accessToken: () => 't',
  permissionsIn: () => of(new Set(['students.view'])),
  isGuardian: () => true,
  hasPermission: () => true,
  hasPermissionAny: () => true,
};

/** The pages themselves, without what decides who may open them. */
async function open(tree: Routes): Promise<Routes> {
  return Promise.all(
    tree.map(async (route): Promise<Route> => {
      const rest = { ...route };
      const below = route.children ?? ((await route.loadChildren?.()) as Routes | undefined);
      for (const part of [
        'canMatch',
        'canActivate',
        'canActivateChild',
        'canDeactivate',
        'resolve',
        'loadChildren',
      ] as const) {
        delete rest[part];
      }
      return below ? { ...rest, children: await open(below) } : rest;
    }),
  );
}

/** The pages that show one thing, which may not be there, each as the only route there is: two can have the same address. */
const pages = (tree: Routes): { address: string; route: Route }[] =>
  tree.flatMap((route) => {
    if (!route.children)
      return route.redirectTo === undefined ? [{ address: route.path!, route }] : [];
    return pages(route.children).map((page) => ({
      address: [route.path, page.address].filter(Boolean).join('/'),
      route: { ...route, children: [page.route] },
    }));
  });

const all = await open(routes.find((route) => route.path === '')!.children!);
/** Where some pages go then. */
const notFound = all.find(({ path }) => path === '**')!;
const ofOne = pages(all).filter(({ address }) => address.includes(':'));

/** The addresses of a form that changes something. */
const isForm = (address: string) => address.endsWith('/edit');

describe.each([
  { status: 503, branchId: 'b1' },
  { status: 404, branchId: 'b1' },
  { status: 403, branchId: 'b1' },
  // For somebody who works in several branches and has chosen none.
  { status: 503, branchId: null },
])(
  'a page whose content the API refuses with $status, in branch $branchId',
  ({ status, branchId }) => {
    it.each(ofOne)(
      'has a title, which can have the focus: $address',
      async ({ address, route }) => {
        TestBed.configureTestingModule({
          imports: [
            TranslocoTestingModule.forRoot({
              langs: { en: {} },
              translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
            }),
          ],
          providers: [
            // What the modules give each other. What starts the app is left out.
            appConfig.providers.filter((provider) => 'provide' in provider),
            provideHttp(),
            provideTheme(),
            provideHttpClientTesting(),
            provideRouter([route, notFound], withComponentInputBinding()),
            { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
            { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
            { provide: AuthService, useValue: everybody },
          ],
        });
        const http = TestBed.inject(HttpTestingController);
        const roles = [{ id: 'r1', nameAr: '', nameEn: '', systemKey: 'supervisor' }];
        TestBed.inject(BranchContextService).replace({
          userId: 'u1',
          branches: [{ id: 'b1', code: 'b1', nameAr: 'b1', nameEn: 'b1', isActive: true, roles }],
          activeBranchId: branchId,
        });
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/' + address.replace(/:\w+/g, 'x1'));
        // A page reads one thing after another, and some things twice.
        await vi.waitFor(async () => {
          for (const request of http.match(() => true)) {
            if (!request.cancelled) {
              request.flush({ status, code: 'unexpected' }, { status, statusText: 'Refused' });
            }
          }
          await harness.fixture.whenStable();
          const titles = harness.routeNativeElement?.querySelectorAll('h1[tabindex="-1"]');
          expect(titles).toHaveLength(1);
        });
        if (!isForm(address)) return;
        const page = harness.routeNativeElement!;
        // Nobody fills in what cannot be saved.
        expect(page.querySelector('form')).toBeNull();
        // What belongs to a branch is not asked for without one.
        if (!branchId && page.querySelector('app-empty-state')) return;
        const isNotFound = page.querySelector('h1')!.textContent.trim() === 'notFound.title';
        expect(isNotFound || !!page.querySelector('app-load-failed button')).toBe(true);
        if (isNotFound) expect(status).toBe(404);
      },
    );
  },
);
