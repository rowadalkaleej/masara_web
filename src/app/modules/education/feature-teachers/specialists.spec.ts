import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  LanguageService,
  MyBranch,
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { educationRoutes } from '../education.routes';
import { EDUCATION_DEFINITION_TYPES } from '../education.types';
import { buttonIn } from '../feature-scheduling/testing';

@Component({ template: 'forbidden' })
class Forbidden {}

const VIEW = ['education.structure.view', 'education.teachers.view'];
const MANAGE = [...VIEW, 'education.teachers.manage'];

const LIST = '/api/v1/education/branches/ruh/specialists';

const branch = (id: string, nameAr: string, nameEn: string): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr,
  nameEn,
  isActive: true,
  roles: [],
});
const speech = { id: 'p1', code: 'SPEECH', nameAr: 'أخصائي نطق', nameEn: 'Speech', isActive: true };
const autism = { id: 'p2', code: 'AUTISM', nameAr: 'توحد', nameEn: 'Autism', isActive: false };
const mona = {
  userId: 'u1',
  fullName: 'منى سعد',
  fullNameEn: 'Mona Saad',
  email: 'mona@example.test',
  employeeCode: 'E-7',
  specializations: [speech, autism],
};
const omar = {
  userId: 'u2',
  fullName: 'عمر علي',
  fullNameEn: null,
  email: 'omar@example.test',
  employeeCode: null,
  specializations: [],
};
const pageOf = (...items: unknown[]) => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount: items.length,
});

/** Opens a page of the module for someone with these permissions in Riyadh, over a mocked API, with keys as texts. */
async function open(
  url: string,
  permissions: string[],
  language: 'ar' | 'en' = 'ar',
  inBranch = true,
) {
  const granted = new Set(permissions);
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [language]: {} },
        translocoConfig: { availableLangs: [language], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter(
        [
          { path: 'education', children: educationRoutes },
          { path: 'forbidden', component: Forbidden },
        ],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: DEFINITION_TYPES,
        multi: true,
        useValue: [
          ...EDUCATION_DEFINITION_TYPES,
          {
            type: 'catalog.specialization',
            api: '/catalog/specializations',
            route: '/catalog/specializations',
            labelKey: 'definitions.types.catalog_specialization',
          },
        ],
      },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => false,
          user: () => null,
          permissions: () => granted,
          hasPermission: (p: string | string[]) => [p].flat().every((code) => granted.has(code)),
          hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
        },
      },
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  const context = TestBed.inject(BranchContextService);
  context.replace({
    userId: 'me',
    branches: [branch('ruh', 'الرياض', 'Riyadh'), branch('jed', 'جدة', 'Jeddah')],
    activeBranchId: inBranch ? 'ruh' : null,
  });
  const harness = await RouterTestingHarness.create();
  await TestBed.inject(Router).navigateByUrl(url);
  harness.detectChanges();
  const el = harness.fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  const tick = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  };
  /** The one request to this address, once it goes out: the page waits for the typing to stop. */
  const requestTo = async (address: string, method = 'GET') => {
    const matches = () => http.match((r) => r.url === address && r.method === method);
    for (let i = 0; i < 300; i++) {
      harness.detectChanges();
      const found = matches();
      if (found.length > 1) throw new Error(`${found.length} requests to ${address}`);
      if (found.length) return found[0];
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`No ${method} ${address}`);
  };
  return {
    el,
    http,
    context,
    tick,
    requestTo,
    rows: () => [...el.querySelectorAll<HTMLElement>('tr.mat-mdc-row')],
    answer: async (body: unknown, address = LIST) => {
      const request = await requestTo(address);
      request.flush(body as object);
      await tick();
      return request.request;
    },
  };
}

describe('the specialists of the active branch', () => {
  afterEach(() => localStorage.clear());

  it('shows their name, employee code and specializations', async () => {
    const { el, answer, rows } = await open('/education/specialists', VIEW);
    const asked = await answer(pageOf(mona, omar));
    expect(asked.params.get('page')).toBe('1');
    expect(asked.params.get('pageSize')).toBe('20');
    expect(el.querySelector('h1')!.textContent).toContain('education.specialists.title');
    expect(el.textContent).toContain('الرياض');
    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('منى سعد');
    expect(rows()[0].textContent).toContain('E-7');
    expect(rows()[0].textContent).toContain('أخصائي نطق');
  });

  it('marks who has no specialization, and only them', async () => {
    const { answer, rows } = await open('/education/specialists', VIEW);
    await answer(pageOf(mona, omar));
    expect(rows()[0].querySelector('.tag-warning')).toBeNull();
    expect(rows()[1].querySelector('.tag-warning')!.textContent).toContain(
      'education.specialists.noSpecialization',
    );
  });

  it('says which specialization is inactive', async () => {
    const { answer, rows } = await open('/education/specialists', VIEW);
    await answer(pageOf(mona));
    const tags = [...rows()[0].querySelectorAll('app-tag')].map((t) => t.textContent!.trim());
    expect(tags[0]).not.toContain('status.inactive');
    expect(tags[1]).toContain('توحد');
    expect(tags[1]).toContain('status.inactive');
  });

  it('shows the English name in English, or the only one there is', async () => {
    const { answer, rows } = await open('/education/specialists', VIEW, 'en');
    await answer(pageOf(mona, omar));
    expect(rows()[0].textContent).toContain('Mona Saad');
    expect(rows()[0].textContent).toContain('Speech');
    expect(rows()[1].textContent).toContain('عمر علي');
  });

  it('searches from the first page', async () => {
    const { el, answer } = await open('/education/specialists', VIEW);
    await answer({ ...pageOf(mona, omar), totalCount: 45 });
    el.querySelector<HTMLButtonElement>('.mat-mdc-paginator-navigation-next')!.click();
    expect((await answer({ ...pageOf(omar), page: 2, totalCount: 45 })).params.get('page')).toBe(
      '2',
    );

    const search = el.querySelector<HTMLInputElement>('.toolbar input')!;
    search.value = ' E-7 ';
    search.dispatchEvent(new Event('input'));
    const asked = await answer(pageOf(mona));
    expect(asked.params.get('search')).toBe('E-7');
    expect(asked.params.get('page')).toBe('1');
  });

  it('says when there are none', async () => {
    const { el, answer } = await open('/education/specialists', VIEW);
    expect(el.textContent).not.toContain('education.specialists.empty');
    await answer(pageOf());
    expect(el.textContent).toContain('education.specialists.empty');
  });

  it('can be tried again when it could not be loaded, and does not look empty', async () => {
    const { el, requestTo, answer, tick, rows } = await open('/education/specialists', VIEW);
    (await requestTo(LIST)).flush(null, { status: 503, statusText: 'Unavailable' });
    await tick();
    expect(el.textContent).not.toContain('education.specialists.empty');
    buttonIn(el, 'common.retry')!.click();
    await answer(pageOf(mona));
    expect(rows()).toHaveLength(1);
  });

  it('are read again for another branch, and the former ones are not shown there', async () => {
    const { el, answer, context, tick, rows } = await open('/education/specialists', VIEW);
    await answer(pageOf(mona));
    context.select('jed');
    await tick();
    expect(el.textContent).toContain('جدة');
    expect(el.textContent).not.toContain('منى سعد');
    await answer(pageOf(omar), '/api/v1/education/branches/jed/specialists');
    expect(rows()[0].textContent).toContain('عمر علي');
  });

  it('need an active branch', async () => {
    const { el, http, tick } = await open('/education/specialists', VIEW, 'ar', false);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await tick();
    expect(el.textContent).toContain('education.noBranch');
    http.expectNone((r) => r.url.endsWith('/specialists'));
  });

  it('are not open to someone who may not view teachers', async () => {
    await open('/education/specialists', ['education.structure.view']);
    expect(TestBed.inject(Router).url).toBe('/forbidden');
  });

  it.each([
    ['who may view teachers', VIEW, true],
    ['who may not', ['education.structure.view', 'education.assignments.view'], false],
  ])('are in the menu and on the landing page, beside the teachers: %s', async (_, held, shown) => {
    const { el } = await open('/education', held);
    const linksIn = (selector: string) =>
      [...el.querySelectorAll(`${selector} a`)].map((a) => a.getAttribute('href'));
    for (const links of [linksIn('nav'), linksIn('app-definition-overview')]) {
      expect(links).toContain(shown ? '/education/teachers' : '/education/assignments');
      expect(links.includes('/education/specialists')).toBe(shown);
      if (shown) {
        expect(links.indexOf('/education/specialists')).toBe(
          links.indexOf('/education/teachers') + 1,
        );
      }
    }
  });
});

describe('the specializations of a specialist', () => {
  afterEach(() => localStorage.clear());

  const LOOKUP = '/api/v1/catalog/specializations/lookup';
  const SAVE = `${LIST}/u1/specializations`;
  const EDIT = 'education.specialists.editNamed';
  const behaviour = { id: 'p3', code: 'ABA', nameAr: 'سلوك', nameEn: 'Behaviour', isActive: true };
  const named = (s: typeof speech) => ({
    ...s,
    type: 'catalog.specialization',
    parentId: null,
    sequence: 1,
    isEffectivelyActive: s.isActive,
  });

  /** Opens the dialog of Mona, and answers what its picker asks. */
  async function edit(person: typeof mona = mona) {
    const page = await open('/education/specialists', MANAGE);
    await page.answer(pageOf(person, omar));
    buttonIn(page.rows()[0], EDIT)!.click();
    await page.tick();
    const dialog = () => document.querySelector<HTMLElement>('app-specialist-dialog');
    const until = async (done: () => boolean) => {
      for (let i = 0; i < 300 && !done(); i++) {
        // The names of those chosen, or those that can be added.
        for (const r of page.http.match((q) => q.url === LOOKUP)) {
          r.flush(r.request.params.has('ids') ? [speech, autism].map(named) : [named(behaviour)]);
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
        await page.tick();
      }
      return done();
    };
    const chips = () => [...dialog()!.querySelectorAll('mat-chip-row')].map((c) => c.textContent!);
    await until(() => chips().length === person.specializations.length);
    return {
      ...page,
      dialog,
      until,
      chips,
      remove: async (code: string) => {
        dialog()!.querySelector<HTMLElement>(`mat-chip-row[data-code="${code}"] button`)!.click();
        await page.tick();
      },
      save: async () => {
        dialog()!
          .querySelector('form')!
          .dispatchEvent(new Event('submit', { cancelable: true }));
        await page.tick();
      },
      messages: () =>
        TestBed.inject(NotificationService)
          .notifications()
          .map((n) => [n.severity, n.messageKey]),
    };
  }

  it('are read only without the permission to manage teachers', async () => {
    const { answer, rows } = await open('/education/specialists', VIEW);
    await answer(pageOf(mona, omar));
    expect(rows().flatMap((r) => [...r.querySelectorAll('button')])).toEqual([]);
    expect(rows()[0].querySelectorAll('td')).toHaveLength(3);
  });

  it('are replaced in one save, and the list is read again', async () => {
    const page = await edit();
    expect(page.dialog()!.textContent).toContain('منى سعد');
    expect(page.chips()[0]).toContain('أخصائي نطق');
    expect(page.chips()[1]).toContain('توحد');

    await page.remove('AUTISM');
    page
      .dialog()!
      .querySelector('#specialist-specializations')!
      .dispatchEvent(new Event('focusin', { bubbles: true }));
    const option = () => document.querySelector<HTMLElement>('mat-option[data-code="ABA"]');
    expect(await page.until(() => !!option())).toBe(true);
    option()!.click();
    await page.save();
    const saved = { ...mona, specializations: [speech, behaviour] };
    const request = await page.requestTo(SAVE, 'PUT');
    expect(request.request.body).toEqual({ specializationIds: ['p1', 'p3'] });
    request.flush(saved);
    await page.answer(pageOf(saved));
    expect(await page.until(() => !page.dialog())).toBe(true);
    expect(page.rows()[0].textContent).toContain('سلوك');
    expect(page.messages()).toEqual([['success', 'education.specialists.saved']]);
  });

  it('can all be removed', async () => {
    const { remove, save, requestTo } = await edit();
    await remove('AUTISM');
    await remove('SPEECH');
    await save();
    expect((await requestTo(SAVE, 'PUT')).request.body).toEqual({ specializationIds: [] });
  });

  it('are sent once when saved twice', async () => {
    const { save, http } = await edit();
    await save();
    await save();
    expect(http.match((r) => r.method === 'PUT')).toHaveLength(1);
  });

  it('stay in the dialog with the reason when one of them is refused', async () => {
    const { dialog, save, requestTo, tick, chips, messages } = await edit();
    await save();
    (await requestTo(SAVE, 'PUT')).flush(
      { code: 'education.teachers.specialization_invalid' },
      { status: 400, statusText: 'Refused' },
    );
    await tick();
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain(
      'education.errors.teachers.specialization_invalid',
    );
    expect(chips()).toHaveLength(2);
    expect(messages()).toEqual([]);
    await save();
    expect((await requestTo(SAVE, 'PUT')).request.body).toEqual({
      specializationIds: ['p1', 'p2'],
    });
  });

  it('are not saved for someone who is no longer a specialist of the branch, who leaves the list', async () => {
    const { dialog, save, until, requestTo, answer, messages, rows } = await edit();
    await save();
    (await requestTo(SAVE, 'PUT')).flush(
      { code: 'education.specialists.not_found' },
      { status: 404, statusText: 'Not found' },
    );
    await answer(pageOf(omar));
    expect(await until(() => !dialog())).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(messages()).toEqual([['error', 'education.errors.specialists.not_found']]);
  });
});
