import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanMatchFn,
  Route,
  Router,
  RouterStateSnapshot,
  UrlSegment,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { AuthService } from './auth.service';
import { anyPermissionGuard, passwordChangeGuard, permissionGuard } from './permission.guard';

describe('permission guards', () => {
  let granted = new Set<string>();
  let mustChange = false;

  beforeEach(() => {
    granted = new Set();
    mustChange = false;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            hasPermission: (p: string[]) => p.every((code) => granted.has(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
            user: () => ({ mustChangePassword: mustChange }),
          },
        },
      ],
    });
  });

  const serialize = (tree: UrlTree) => TestBed.inject(Router).serializeUrl(tree);

  it('lets in a user holding the permission in the active branch, and sends others to forbidden', () => {
    const guard = permissionGuard('identity.users.view');
    const run = () =>
      TestBed.runInInjectionContext(() =>
        guard({} as Route, [] as UrlSegment[], {} as Parameters<CanMatchFn>[2]),
      );

    expect(serialize(run() as UrlTree)).toBe('/forbidden');
    granted = new Set(['identity.users.view']);
    expect(run()).toBe(true);
  });

  it('lets in a user holding any one of the permissions, and sends others to forbidden', () => {
    const guard = anyPermissionGuard('identity.users.view', 'identity.supervisors.appoint');
    const run = () =>
      TestBed.runInInjectionContext(() =>
        guard({} as Route, [] as UrlSegment[], {} as Parameters<CanMatchFn>[2]),
      );

    granted = new Set(['identity.roles.view']);
    expect(serialize(run() as UrlTree)).toBe('/forbidden');
    granted = new Set(['identity.supervisors.appoint']);
    expect(run()).toBe(true);
    granted = new Set(['identity.users.view']);
    expect(run()).toBe(true);
  });

  it('keeps a user with a temporary password on the change-password page', () => {
    const run = (url: string) =>
      TestBed.runInInjectionContext(() =>
        passwordChangeGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
      );

    expect(run('/identity/users')).toBe(true);
    mustChange = true;
    expect(serialize(run('/identity/users') as UrlTree)).toBe('/me/password');
    expect(run('/me/password')).toBe(true);
  });
});
