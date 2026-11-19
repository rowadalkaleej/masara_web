import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { authGuard, guestGuard, safeReturnUrl } from './auth.guards';
import { AuthService } from './auth.service';

describe('auth guards', () => {
  let signedIn = false;

  beforeEach(() => {
    signedIn = false;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(),
        { provide: AuthService, useValue: { isAuthenticated: () => signedIn } },
      ],
    });
  });

  const run = (guard: typeof authGuard, url: string) =>
    TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );

  it('sends a signed-out user to sign-in with the page they asked for', () => {
    const result = run(authGuard, '/identity/users?status=active') as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe(
      '/auth/sign-in?returnUrl=%2Fidentity%2Fusers%3Fstatus%3Dactive',
    );
  });

  it('lets a signed-in user into the app and keeps them off the sign-in page', () => {
    signedIn = true;
    expect(run(authGuard, '/identity')).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(run(guestGuard, '/auth/sign-in') as UrlTree)).toBe(
      '/',
    );
  });

  it('follows only same-app return URLs', () => {
    expect(safeReturnUrl('/identity/users')).toBe('/identity/users');
    expect(safeReturnUrl('//evil.example')).toBe('/');
    expect(safeReturnUrl('/\\evil.example')).toBe('/');
    expect(safeReturnUrl('https://evil.example')).toBe('/');
    expect(safeReturnUrl(undefined)).toBe('/');
  });
});
