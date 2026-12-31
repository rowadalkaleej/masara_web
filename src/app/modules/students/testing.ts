import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Provider, Type, signal } from '@angular/core';
import { TestBed, TestModuleMetadata } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { APP_CONFIG, AuthService, MyBranch, provideHttp, provideTheme } from '@core';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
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

/** The real services over a mocked API, with the keys as texts, except for those that are given. */
export const overMockedApi = (texts: Translation = {}) =>
  ({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: texts },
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

/** What the student file gives its parts, for a student of Riyadh. */
export const providePermissions = () => ({
  provide: StudentPermissions,
  useFactory: () => new StudentPermissions(signal('ruh')),
});

export const UNAVAILABLE = { status: 503, statusText: 'Service Unavailable' };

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

/** Types in a field of the page or of an open dialog. */
export async function typeIn(id: string, text: string): Promise<void> {
  const field = document.querySelector<HTMLInputElement>(`#${id}`)!;
  field.value = text;
  field.dispatchEvent(new Event('input'));
  await TestBed.inject(ApplicationRef).whenStable();
}

/** Tries to leave the open dialog in each way there is: its button to close, Escape, and a click beside it. */
export async function tryToClose(): Promise<void> {
  document.querySelector<HTMLButtonElement>('mat-dialog-container [mat-dialog-close]')!.click();
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
  );
  document.querySelector<HTMLElement>('.cdk-overlay-dark-backdrop')?.click();
  await TestBed.inject(ApplicationRef).whenStable();
}

/** Fills the open dialog of a guardian for a person who has no account yet, with the dates of their ID, and saves it. */
export async function addNewGuardian(id: { issued: string; expires: string }): Promise<void> {
  const settle = () => TestBed.inject(ApplicationRef).whenStable();
  await settle();
  const dialog = document.querySelector('app-guardian-dialog')!;
  [...dialog.querySelectorAll('button')]
    .find((b) => b.textContent.includes('students.guardians.newParent'))!
    .click();
  await settle();
  for (const [field, text] of [
    ['nameAr-first', 'خالد'],
    ['nameAr-family', 'الحربي'],
    ['email', 'khalid@parents.test'],
    ['phone', '0551234567'],
    ['nationalId', '1012345678'],
    ['idIssueDate', id.issued],
    ['idExpiryDate', id.expires],
  ]) {
    await typeIn(`parent-${field}`, text);
  }
  dialog.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
}

/**
 * A part of the student file over the mocked API, for a user who works in the branch of the student with these permissions. `inputs` is what the
 * file gives it, made in an injection context.
 */
export async function openPart<T>(
  part: Type<T>,
  permissions: readonly string[],
  inputs: () => Record<string, unknown>,
  more: Provider[] = [],
) {
  const { imports, providers } = overMockedApi();
  TestBed.configureTestingModule({
    imports,
    providers: [
      ...providers,
      providePermissions(),
      // A dialog is gone at once, so that one which closes is not taken for one that stays.
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      more,
    ],
  });
  await signIn(permissions);
  const fixture = TestBed.createComponent(part);
  const show = async (given: Record<string, unknown>) => {
    for (const [name, value] of Object.entries(given)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
  };
  await show(TestBed.runInInjectionContext(inputs));
  return {
    el: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
    settle: () => fixture.whenStable(),
    show,
  };
}
