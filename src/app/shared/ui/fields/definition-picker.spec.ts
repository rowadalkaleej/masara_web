import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, DEFINITION_TYPES, LanguageService } from '@core';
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

  const goal = {
    id: 'g1',
    type: 'catalog.skill',
    code: 'A_LONG_CODE',
    nameAr: 'يحكي قصة',
    nameEn: 'Tells a story',
    parentId: null,
    sequence: 1,
    isActive: true,
    isEffectivelyActive: true,
  };

  it('shows the name of what is chosen before its code', () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selected.set([goal]);
    fixture.detectChanges();
    expect(el.querySelector('input')!.value).toBe('يحكي قصة · A_LONG_CODE');
    fixture.componentRef.setInput('multiple', true);
    fixture.detectChanges();
    const chip = el.querySelector('mat-chip-row')!.textContent!;
    const remove = el.querySelector('mat-chip-row button')!;
    expect(remove.getAttribute('aria-label')).toBe('common.remove · يحكي قصة');
    expect(chip.indexOf('يحكي قصة')).toBeLessThan(chip.indexOf('A_LONG_CODE'));
  });

  it('marks a name in the other language, in the list and where it is chosen', async () => {
    const { fixture, http } = setup();
    const el = fixture.nativeElement as HTMLElement;
    void TestBed.inject(LanguageService).use('en');
    const arabic = { ...goal, nameEn: goal.nameAr };
    fixture.componentInstance.selected.set([arabic]);
    fixture.detectChanges();
    expect(el.querySelector('input')!.lang).toBe('ar');
    fixture.componentRef.setInput('multiple', true);
    fixture.detectChanges();
    expect(el.querySelector('mat-chip-row [lang=ar]')!.textContent).toBe('يحكي قصة');
    el.querySelector('input')!.dispatchEvent(new Event('focusin'));
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    http.expectOne((r) => !r.params.has('ids')).flush([{ ...arabic, id: 'g2' }]);
    fixture.detectChanges();
    expect(document.querySelector('mat-option [lang=ar]')!.textContent).toBe('يحكي قصة');
  });

  it('keeps what is chosen when the names cannot be loaded', () => {
    const { fixture, http } = setup();
    const el = fixture.nativeElement as HTMLElement;
    const changed = vi.fn();
    fixture.componentRef.setInput('multiple', true);
    fixture.componentInstance.registerOnChange(changed);
    fixture.componentInstance.writeValue(['a', 'b', 'c']);
    http
      .expectOne((r) => r.params.has('ids'))
      .flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(el.querySelectorAll('mat-chip-row')).toHaveLength(3);
    el.querySelector<HTMLElement>('mat-chip-row button')!.click();
    expect(changed).toHaveBeenLastCalledWith(['b', 'c']);
  });

  it('keeps the search field out of the grid of chips, and names both', () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('multiple', true);
    fixture.componentRef.setInput('label', 'Goals');
    fixture.detectChanges();
    const grid = el.querySelector('mat-chip-grid')!;
    expect(grid.hasAttribute('aria-label')).toBe(false);
    fixture.componentInstance.selected.set([goal]);
    fixture.detectChanges();
    expect(grid.getAttribute('aria-label')).toBe('Goals');
    expect(grid.querySelector('input')).toBeNull();
    expect(el.querySelector('input')!.getAttribute('aria-label')).toBe('Goals');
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

  const lookup = (r: { url: string }) => r.url === '/api/v1/catalog/skills/lookup';
  const options = () =>
    [...document.querySelectorAll('mat-option')].map((o) => o.textContent.trim());

  it('says that nothing matches only once that was answered', () => {
    const { fixture, http } = setup();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector('input')!.dispatchEvent(new Event('focusin'));
    fixture.detectChanges();
    expect(options()).toEqual(['common.searching']);
    vi.advanceTimersByTime(250);
    http.expectOne(lookup).flush([]);
    fixture.detectChanges();
    expect(options()).toEqual(['definitions.picker.none']);
  });

  it('offers nobody from the first key until the answer, and never what an older search found', () => {
    const { fixture, http } = setup();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const asked = (search: string) =>
      http.expectOne((r) => lookup(r) && (r.params.get('search') ?? '') === search);
    input.dispatchEvent(new Event('focusin'));
    vi.advanceTimersByTime(250);
    asked('').flush([goal]);
    fixture.detectChanges();
    expect(options()).toEqual(['A_LONG_CODE يحكي قصة']);

    type('a');
    expect(options()).toEqual(['common.searching']);
    expect(document.querySelector('mat-option')!.getAttribute('aria-disabled')).toBe('true');
    vi.advanceTimersByTime(250);
    const older = asked('a');
    type('ab');
    expect(older.cancelled).toBe(true);
    expect(options()).toEqual(['common.searching']);
    vi.advanceTimersByTime(250);
    fixture.detectChanges();
    expect(options()).toEqual(['common.searching']);
    asked('ab').flush([{ ...goal, code: 'NEW' }]);
    fixture.detectChanges();
    expect(options()).toEqual(['NEW يحكي قصة']);
  });

  it.each([false, true])(
    'says that the search failed, and searches again (several: %s)',
    (multiple) => {
      const { fixture, http } = setup();
      const el = fixture.nativeElement as HTMLElement;
      fixture.componentRef.setInput('multiple', multiple);
      fixture.componentRef.setInput('placeholder', 'All');
      fixture.detectChanges();
      const input = el.querySelector('input')!;
      const again = () => el.querySelector<HTMLButtonElement>('button[aria-label="common.retry"]');
      vi.advanceTimersByTime(250);
      expect(again()).toBeNull();
      http.expectOne(lookup).flush(null, { status: 503, statusText: 'Unavailable' });
      fixture.detectChanges();
      expect(input.placeholder).toBe('common.loadFailed');
      expect(el.querySelector('[role=status]')?.textContent).toBe('common.loadFailed');
      input.dispatchEvent(new Event('focusin'));
      fixture.detectChanges();
      expect(options()).toEqual(['common.loadFailed']);

      again()!.click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(input);
      expect(again()).toBeNull();
      http.expectOne(lookup).flush([goal]);
      fixture.detectChanges();
      expect(options()).toEqual(['A_LONG_CODE يحكي قصة']);
      expect(el.querySelector('[role=status]')?.textContent).toBe('');
    },
  );

  it('gives the focus to the search field when "Clear" goes away with what was chosen', () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selected.set([goal]);
    fixture.detectChanges();
    const clear = el.querySelector<HTMLButtonElement>('button[aria-label="common.clear"]')!;
    clear.focus();
    clear.click();
    fixture.detectChanges();
    expect(clear.isConnected).toBe(false);
    expect(document.activeElement).toBe(el.querySelector('input'));
  });
});
