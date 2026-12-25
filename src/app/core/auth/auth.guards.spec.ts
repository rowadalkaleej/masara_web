import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { authGuard, guestGuard, safeReturnUrl } from './auth.guards';
import { AuthService } from './auth.service';
import { permissionGuard } from './permission.guard';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

describe('auth guards', () => {
  let signedIn = false;

  beforeEach(() => {
    signedIn = false;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'auth/sign-in', component: Stub },
          {
            path: '',
            canMatch: [authGuard],
            children: [
              { path: '', pathMatch: 'full', component: Stub },
              { path: 'page', canMatch: [permissionGuard('page.view')], component: Stub },
              { path: 'forbidden', component: Stub },
            ],
          },
        ]),
        provideHttpClient(),
        {
          provide: AuthService,
          useValue: { isAuthenticated: () => signedIn, hasPermission: () => signedIn },
        },
      ],
    });
  });

  const open = async (url: string) => {
    await (await RouterTestingHarness.create()).navigateByUrl(url);
    return TestBed.inject(Router).url;
  };

  const run = (guard: typeof guestGuard, url: string) =>
    TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );

  it('sends a signed-out user to sign-in with the page they asked for, though it needs a permission', async () => {
    expect(await open('/page?status=active')).toBe(
      '/auth/sign-in?returnUrl=%2Fpage%3Fstatus%3Dactive',
    );
  });

  it('sends a signed-out user who asked for no page to sign-in alone', async () => {
    expect(await open('/')).toBe('/auth/sign-in');
  });

  it('lets a signed-in user into the app and keeps them off the sign-in page', async () => {
    signedIn = true;
    expect(await open('/page')).toBe('/page');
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
