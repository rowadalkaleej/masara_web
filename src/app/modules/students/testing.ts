import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed, TestModuleMetadata } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG, AuthService, MyBranch, provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { StudentPermissions } from './ui/student-permissions';

export const PERMISSIONS = '/api/v1/identity/me/permissions';
export const BRANCHES = '/api/v1/identity/me/branches';

export const branch = (id: string): MyBranch => ({
  ...{ id, code: id, nameAr: id, nameEn: id, isActive: true },
  roles: [{ id: 'r1', nameAr: '', nameEn: '', systemKey: 'teacher' }],
});

/** What `me/branches` and then `me/permissions` answer. */
export async function answerAccess(
  http: HttpTestingController,
  permissions: readonly string[],
  branches: readonly string[] = ['ruh', 'jed'],
): Promise<void> {
  for (const [url, body] of [
    [BRANCHES, branches.map(branch)],
    [PERMISSIONS, { branchId: branches[0], permissions }],
  ] as const) {
    http.expectOne((r) => r.url === url).flush(body);
    await new Promise<void>((resolve) => setTimeout(resolve));
  }
}

/** The real services over a mocked API, with the keys as texts. */
export const overMockedApi = () =>
  ({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideRouter([]),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
    ],
  }) satisfies TestModuleMetadata;

/** What the student file gives its parts, for a student of this branch. */
export const providePermissions = (branchId = 'ruh') => ({
  provide: StudentPermissions,
  useFactory: () => new StudentPermissions(signal(branchId)),
});

/** Signs in with the real `AuthService` over the mocked API: the user works in Riyadh (`ruh`) with these permissions, and has Jeddah (`jed`) too. */
export async function signIn(permissions: readonly string[] = []): Promise<void> {
  localStorage.clear();
  const http = TestBed.inject(HttpTestingController);
  const restored = TestBed.inject(AuthService).restore();
  http.expectOne('/api/v1/identity/auth/refresh').flush({
    ...{ accessToken: 't', expiresAt: new Date(Date.now() + 900_000).toISOString() },
    user: { id: 'u1', fullName: 'Sara', mustChangePassword: false },
  });
  await new Promise<void>((resolve) => setTimeout(resolve));
  await answerAccess(http, permissions);
  await restored;
}
