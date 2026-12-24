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

  it('shows a diagnosis with its codes, sub-types, severity flag and specializations', async () => {
    const { el } = await openDetails(READER);
    const text = el.querySelector('dl')!.textContent!;
    expect(text).toContain('F84.0');
    expect(text).toContain('definitions.yes');
    expect(text).toContain('WITH_ID');
    expect(text).toContain('S1');
    expect(el.querySelector('.summary')!.textContent).toContain('definitions.review.notReviewed');
  });

  it('gives a reader no action, and a maintainer only Edit', async () => {
    const reader = await openDetails(READER);
    expect(reader.el.querySelectorAll('.actions a, .actions button')).toHaveLength(0);

    TestBed.resetTestingModule();
    const maintainer = await openDetails(MAINTAINER);
    const actions = [...maintainer.el.querySelectorAll('.actions a, .actions button')];
    expect(actions).toHaveLength(1);
    expect(actions[0].textContent).toContain('definitions.actions.edit');
  });

  it('keeps the form from a reader', async () => {
    const { el } = await open('/catalog/medical-diagnoses/new', READER);
    expect(el.textContent).toContain('forbidden');
  });

  it('lists the diagnoses of one category, without a review filter or lifecycle actions', async () => {
    const { harness, http, el } = await open('/catalog/medical-diagnoses?parentId=c1', MAINTAINER);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const request = http.expectOne((r) => r.url === API);
    expect(request.request.params.get('parentId')).toBe('c1');
    expect(request.request.params.has('review')).toBe(false);
    request.flush({ items: [row], page: 1, pageSize: 20, totalCount: 1 });
    harness.detectChanges();

    expect(el.textContent).toContain('definitions.review.notReviewed');
    expect(el.querySelector('[aria-label="definitions.review.label"]')).toBeNull();
    el.querySelector<HTMLButtonElement>('button[aria-label="common.actions D1"]')!.click();
    harness.detectChanges();
    const items = [...document.querySelectorAll('[mat-menu-item]')].map((i) => i.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('definitions.actions.open');
    expect(items[1]).toContain('definitions.actions.edit');
  });

  it('saves the whole diagnosis, leaving empty codes out and clearing links with an empty list', async () => {
    const { harness, http, el } = await open('/catalog/medical-diagnoses/d1/edit', MAINTAINER);
    http.expectOne(`${API}/d1`).flush({
      ...details,
      attributes: { icd10: ' F84.0 ' },
      links: { requiredSpecializations: [] },
    });
    harness.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const put = http.expectOne((r) => r.method === 'PUT' && r.url === `${API}/d1`);
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body.parentId).toBe('c1');
    expect(put.request.body.code).toBeUndefined();
    expect(put.request.body.attributes).toEqual({ icd10: 'F84.0', usesSeverity: false });
    expect(put.request.body.links).toEqual({ requiredSpecializations: [] });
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
