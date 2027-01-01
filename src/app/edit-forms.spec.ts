import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { APP_CONFIG, AuthService, BranchContextService, provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectFocusOn } from '@shared/testing';
import { of } from 'rxjs';
import { appConfig } from './app.config';
import { routes } from './app.routes';

/** Somebody who may do everything. */
const everybody = {
  ...{ user: signal({ id: 'u1', fullName: 'Sara' }), permissions: signal({ has: () => true }) },
  ...{ permissionsBranchId: signal('b1'), portal: signal('staff') },
  ...{
    hasBothPortals: () => false,
    isAuthenticated: () => true,
    accessToken: () => 't',
    isGuardian: () => false,
  },
  permissionsIn: () => of(new Set()),
  ...{ hasPermission: () => true, hasPermissionAny: () => true },
};

const names = { nameAr: 'اسم', nameEn: 'Name', version: 3 };
const FORMS = [
  {
    of: 'a definition',
    address: '/education/stages/x1/edit',
    api: '/api/v1/education/stages/x1',
    title: 'definitions.form.edit',
    record: { id: 'x1', code: 'PRI', ...names, parentId: null, ancestors: [], attributes: {} },
  },
  {
    of: 'a role',
    address: '/identity/roles/x1/edit',
    api: '/api/v1/identity/roles/x1',
    title: 'identity.roles.editTitle',
    record: { id: 'x1', ...names, level: 'branch', description: null, permissions: [] },
  },
  {
    of: 'a group',
    address: '/education/groups/x1/edit',
    api: '/api/v1/education/branches/b1/groups/x1',
    title: 'education.groups.edit',
    record: {
      ...{ id: 'x1', code: 'A1', ...names, academicYearId: 'y1', capacity: 20, warnings: [] },
      ...{ programId: null, stageId: null, gradeId: null, domainIds: [] },
    },
  },
  {
    of: 'a branch',
    address: '/organization/branches/x1/edit',
    api: '/api/v1/organization/branches/x1',
    title: 'organization.branches.editTitle',
    record: { id: 'x1', code: 'RUH', ...names, city: 'Riyadh', logoVersion: null },
  },
  {
    of: 'a checklist',
    address: '/catalog/checklists/x1/edit',
    api: '/api/v1/catalog/checklists/x1',
    title: 'definitions.form.edit',
    record: {
      ...{ id: 'x1', code: 'C1', ...names },
      attributes: {
        discipline: 'slt',
        masteryRule: { percent: 80, sessions: 3, consecutive: true },
      },
      ...{ references: {}, links: {}, currentVersion: 1, currentVersionIsUsed: false },
      sections: [],
    },
  },
];
const UNAVAILABLE = { status: 503, statusText: 'Service Unavailable' };
const CONFLICT = { status: 409, statusText: 'Conflict' };

describe.each(FORMS)('the form that changes $of', ({ address, api, title, record }) => {
  async function open() {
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
        provideRouter(
          routes.find(({ path }) => path === '')!.children!,
          withComponentInputBinding(),
        ),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: AuthService, useValue: everybody },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [{ id: 'b1', code: 'b1', nameAr: 'b1', nameEn: 'b1', isActive: true, roles: [] }],
      activeBranchId: 'b1',
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(address);
    const settle = () => harness.fixture.whenStable();
    const answer = async (body: object | null, refused?: object, method = 'GET') => {
      http.expectOne((r) => r.url === api && r.method === method).flush(body, refused);
      await settle();
    };
    const el = harness.fixture.nativeElement as HTMLElement;
    return {
      ...{ el, answer, settle },
      name: () => el.querySelector<HTMLInputElement>('#nameEn')?.value,
      titles: () => [...el.querySelectorAll('h1')].map((h) => h.textContent.trim()),
      type: async (text: string) => {
        const field = el.querySelector<HTMLInputElement>('#nameEn')!;
        field.value = text;
        field.dispatchEvent(new Event('input'));
        await settle();
      },
      sent: (method: string) => http.expectOne((r) => r.url === api && r.method === method).request,
      press: async (text: string) => {
        const button = [...el.querySelectorAll('button')].find((b) =>
          b.textContent.includes(text),
        )!;
        button.focus();
        button.click();
        await settle();
      },
    };
  }

  it('comes with what was read, under the title that was there before', async () => {
    const { el, answer, name, titles } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('input[type=file]')).toBeNull();
    const shown = el.querySelector('h1');
    expect(titles()).toEqual([expect.stringContaining(title)]);

    await answer(record);
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(name()).toBe('Name');
    expect(el.querySelector('h1')).toBe(shown);
  });

  it('is not there when the record could not be read, until it is read again', async () => {
    const { el, answer, name, press } = await open();
    await answer(null, UNAVAILABLE);
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('input[type=file]')).toBeNull();
    expect(el.querySelector('app-load-failed')!.textContent).toContain('common.loadFailed');

    await press('common.retry');
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(expectFocusOn(title).tagName).toBe('H1');
    await answer(record);
    expect(name()).toBe('Name');
  });

  it('opens "Page not found" for one that is not there', async () => {
    const { answer, titles, settle } = await open();
    await answer(null, { status: 404, statusText: 'Not Found' });
    await vi.waitFor(async () => {
      await settle();
      expect(titles()).toEqual(['notFound.title']);
    });
    expect(TestBed.inject(Router).url).toBe('/not-found');
  });

  it('goes away when somebody else has saved the record and it cannot be read again', async () => {
    const { el, answer, name, type, press, sent } = await open();
    await answer(record);
    await type('Typed');
    await press('common.save');
    await answer({ code: 'common.concurrency_conflict' }, CONFLICT, 'PUT');
    // Most ask first, because what was typed is lost.
    if (el.querySelector('.reload')) {
      expect(name()).toBe('Typed');
      await press('.reload');
    }
    expect(el.querySelector('form')).toBeNull();
    await answer(null, UNAVAILABLE);
    expect(el.querySelector('form')).toBeNull();
    expect(expectFocusOn(title).tagName).toBe('H1');
    await press('common.retry');
    await answer({ ...record, version: 4 });
    expect(name()).toBe('Name');
    expect(el.querySelector('form [role=alert]')).toBeNull();

    await type('Again');
    await press('common.save');
    expect(sent('PUT').headers.get('If-Match')).toBe('"4"');
  });
});
