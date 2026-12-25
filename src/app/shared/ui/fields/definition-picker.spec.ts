import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, DEFINITION_TYPES } from '@core';
import { DefinitionPicker } from './definition-picker';

describe('DefinitionPicker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    TestBed.configureTestingModule({
      imports: [
        DefinitionPicker,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: DEFINITION_TYPES,
          multi: true,
          useValue: [
            {
              type: 'catalog.skill',
              api: '/catalog/skills',
              route: '/catalog/skills',
              labelKey: 'definitions.types.catalog_skill',
            },
          ],
        },
      ],
    });
    const fixture = TestBed.createComponent(DefinitionPicker);
    fixture.componentRef.setInput('type', 'catalog.skill');
    fixture.componentRef.setInput('parentId', 'cat-1');
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController) };
  }

  it("searches the type's lookup within the parent", () => {
    const { http } = setup();
    vi.advanceTimersByTime(250);
    const req = http.expectOne((r) => r.url === '/api/v1/catalog/skills/lookup');
    expect(req.request.params.get('parentId')).toBe('cat-1');
    expect(req.request.params.get('limit')).toBe('30');
    req.flush([]);
  });

  it('loads the names of the chosen ids, inactive ones included', () => {
    const { fixture, http } = setup();
    fixture.componentInstance.writeValue(['a', 'b']);
    const req = http.expectOne(
      (r) => r.url === '/api/v1/catalog/skills/lookup' && r.params.has('ids'),
    );
    expect(req.request.params.get('ids')).toBe('a,b');
    expect(req.request.params.get('includeInactive')).toBe('true');
    req.flush([]);
  });

  it('searches the list when only entries with some attributes fit, past pages it cannot offer', () => {
    const { fixture, http } = setup();
    fixture.componentRef.setInput('attributes', { discipline: 'd1' });
    fixture.componentRef.setInput('exclude', ['s1']);
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    const page = (n: number, id: string) => {
      const request = http.expectOne((r) => r.url === '/api/v1/catalog/skills');
      expect(request.request.params.get('discipline')).toBe('d1');
      expect(request.request.params.get('status')).toBe('active');
      expect(request.request.params.get('page')).toBe(`${n}`);
      request.flush({
        items: [{ id, code: id, nameAr: id, nameEn: id, isEffectivelyActive: true }],
        page: n,
        pageSize: 1,
        totalCount: 3,
      });
    };
    page(1, 's1');
    page(2, 's2');
    http.expectNone((r) => r.url === '/api/v1/catalog/skills');
    const picker = fixture.componentInstance as unknown as { options(): { id: string }[] };
    expect(picker.options().map((o) => o.id)).toEqual(['s2']);
  });
});
