import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: {}, en: {} },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'ar' },
        }),
      ],
    });
    service = TestBed.inject(LanguageService);
  });

  it('defaults to Arabic with right-to-left direction', async () => {
    await service.init();
    expect(service.code()).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
  });

  it('switches to English, flips direction and remembers the choice', async () => {
    await service.use('en');
    expect(service.dir()).toBe('ltr');
    expect(document.documentElement.dir).toBe('ltr');
    expect(localStorage.getItem('masara.lang')).toBe('en');
  });

  it('knows the language that it changes to', async () => {
    await service.use('en');
    expect(service.other()).toBe('ar');
    await service.toggle();
    expect(service.code()).toBe('ar');
    expect(service.other()).toBe('en');
  });
});
