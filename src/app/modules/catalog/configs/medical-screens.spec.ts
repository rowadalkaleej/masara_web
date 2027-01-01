import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, DEFINITION_TYPES, provideHttp, provideTheme } from '@core';
import { DefinitionDetails, DefinitionListItem, definitionRoutes } from '@shared';
import { CATALOG_DEFINITION_TYPES } from '../catalog.types';
import { MEDICAL_CATEGORIES, MEDICAL_DIAGNOSES } from './catalog-configs';

@Component({ template: 'forbidden' })
class Forbidden {}

const READER = ['catalog.view'];
const MAINTAINER = ['catalog.view', 'catalog.special_education.manage'];
const API = '/api/v1/catalog/medical-diagnoses';

const summary = (id: string, type: string) => ({
  id,
  type,
  code: id.toUpperCase(),
  nameAr: id,
  nameEn: id,
  parentId: null,
  sequence: 1,
  isActive: true,
  isEffectivelyActive: true,
});

const details: DefinitionDetails = {
  ...summary('d1', 'catalog.medical_diagnosis'),
  descriptionAr: null,
  descriptionEn: null,
  parentId: 'c1',
  ancestors: [summary('c1', 'catalog.medical_category')],
  attributes: {
    icd10: 'F84.0',
    usesSeverity: true,
    subtypes: [{ code: 'WITH_ID', nameAr: 'مع', nameEn: 'With' }],
  },
  references: {},
  links: { requiredSpecializations: [summary('s1', 'catalog.specialization')] },
  reviewedAt: null,
  reviewedBy: null,
  reviewedByName: null,
  reviewedByNameEn: null,
  revision: 1,
  createdAt: '2026-01-01T00:00:00Z',
  createdBy: null,
  version: 7,
};

const row: DefinitionListItem = {
  ...summary('d1', 'catalog.medical_diagnosis'),
  parentId: 'c1',
  isReviewed: false,
  revision: 1,
  childCount: 0,
  attributes: {},
  createdAt: '2026-01-01T00:00:00Z',
};

describe('medical categories and diagnoses screens', () => {
  async function open(url: string, permissions: string[]) {
    const granted = new Set(permissions);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'catalog/medical-categories', children: definitionRoutes(MEDICAL_CATEGORIES) },
            { path: 'catalog/medical-diagnoses', children: definitionRoutes(MEDICAL_DIAGNOSES) },
            { path: 'forbidden', component: Forbidden },
          ],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            permissions: () => granted,
            hasPermission: (p: string | string[]) => [p].flat().every((code) => granted.has(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl(url);
    harness.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    return { harness, http, el: harness.fixture.nativeElement as HTMLElement };
  }

  async function openDetails(permissions: string[]) {
    const page = await open('/catalog/medical-diagnoses/d1', permissions);
    page.http.expectOne(`${API}/d1`).flush(details);
    page.http.expectOne(`${API}/d1/usage`).flush([]);
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    return page;
  }

  it('shows a diagnosis with its codes, sub-types and severity flag, and its links on the tabs only', async () => {
    const { el } = await openDetails(READER);
    const text = el.querySelector('dl')!.textContent!;
    expect(text).toContain('F84.0');
    expect(text).toContain('definitions.yes');
    expect(text).toContain('WITH_ID');
    // Its own links only: without the inherited ones they would look like all there is.
    expect(text).not.toContain('S1');
    expect(el.querySelector('.summary')!.textContent).toContain('definitions.review.notReviewed');
  });

  it('gives a reader no action', async () => {
    const { el } = await openDetails(READER);
    expect(el.querySelectorAll('.actions a, .actions button')).toHaveLength(0);
  });

  it('keeps the form from a reader', async () => {
    const { el } = await open('/catalog/medical-diagnoses/new', READER);
    expect(el.textContent).toContain('forbidden');
  });

  it('lists the diagnoses of one category', async () => {
    const { harness, http, el } = await open('/catalog/medical-diagnoses?parentId=c1', MAINTAINER);
    const request = await vi.waitFor(() => http.expectOne((r) => r.url === API), { timeout: 4000 });
    // A second request that should not be there may go out just after the first.
    await new Promise((resolve) => setTimeout(resolve, 50));
    harness.detectChanges();
    http.expectNone((r) => r.url === API);
    expect(request.request.params.get('parentId')).toBe('c1');
    request.flush({ items: [row], page: 1, pageSize: 20, totalCount: 1 });
    harness.detectChanges();
    expect(el.querySelector('a[href="/catalog/medical-diagnoses/d1"]')).not.toBeNull();
  });

  it('saves the diagnosis, leaving empty codes out', async () => {
    const { harness, http, el } = await open('/catalog/medical-diagnoses/d1/edit', MAINTAINER);
    http.expectOne(`${API}/d1`).flush({ ...details, attributes: { icd10: ' F84.0 ' } });
    harness.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const put = http.expectOne((r) => r.method === 'PUT' && r.url === `${API}/d1`);
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body.parentId).toBe('c1');
    expect(put.request.body.code).toBeUndefined();
    expect(put.request.body.attributes).toEqual({ icd10: 'F84.0', usesSeverity: false });
  });

  it.each([
    ['medical-categories', 'medical_category'],
    ['medical-diagnoses', 'medical_diagnosis'],
  ])('neither asks for links in the form nor sends any: %s', async (segment, type) => {
    const url = `/api/v1/catalog/${segment}/d1`;
    const { harness, http, el } = await open(`/catalog/${segment}/d1/edit`, MAINTAINER);
    http.expectOne(url).flush({ ...details, type: `catalog.${type}` });
    harness.detectChanges();
    expect(el.querySelector('[id^="link-"]')).toBeNull();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    // The API keeps a set that is not sent, and clears one that is sent empty.
    const put = http.expectOne((r) => r.method === 'PUT' && r.url === url);
    expect(JSON.parse(JSON.stringify(put.request.body))).not.toHaveProperty('links');
  });

  it('does not save a reference code of more than 200 characters, and says so', async () => {
    const { harness, http, el } = await open('/catalog/medical-diagnoses/d1/edit', MAINTAINER);
    http.expectOne(`${API}/d1`).flush({
      ...details,
      attributes: { icd10: 'x'.repeat(200), icd11: 'x'.repeat(201), dsm5Tr: 'x'.repeat(201) },
    });
    harness.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    harness.detectChanges();

    http.expectNone((r) => r.method === 'PUT');
    const errors = [...el.querySelectorAll('.error')].map((e) => e.textContent);
    expect(errors).toEqual(['validation.max_length', 'validation.max_length']);
  });

  it('does not save a diagnosis without a category', async () => {
    const { http, el } = await open('/catalog/medical-diagnoses/new', MAINTAINER);
    const type = (id: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    type('code', 'ASD');
    type('nameAr', 'توحد');
    type('nameEn', 'Autism');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectNone((r) => r.method === 'POST');
  });
});
