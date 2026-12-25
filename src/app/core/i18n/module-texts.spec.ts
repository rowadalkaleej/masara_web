import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, TranslocoPipe, TranslocoService, provideTransloco } from '@jsverse/transloco';
import { Observable, defer, firstValueFrom, of } from 'rxjs';
import { moduleTexts } from './module-texts';

@Component({
  selector: 'app-page',
  imports: [TranslocoPipe],
  template: `{{ 'school.title' | transloco }}`,
})
class Page {}

describe('moduleTexts', () => {
  /** Opens a page of the module "school" as the app does: Arabic falls back to English, the root texts are loaded. */
  async function open(lang: 'ar' | 'en', texts: Record<string, Observable<Translation>>) {
    class Loader {
      getTranslation(path: string): Observable<Translation> {
        return texts[path] ?? of({});
      }
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'school', ...moduleTexts('school'), component: Page }]),
        provideTransloco({
          config: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            fallbackLang: 'en',
            missingHandler: { useFallbackTranslation: true },
            reRenderOnLangChange: true,
            failedRetries: 0,
            prodMode: true,
          },
          loader: Loader,
        }),
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    transloco.setActiveLang(lang);
    await firstValueFrom(transloco.load(lang));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/school');
    return { harness, transloco };
  }

  // Later, as a request does.
  const offline = () => defer(() => Promise.reject(new Error('offline')));

  it.each(['ar', 'en'] as const)(
    'opens the page in %s when its texts cannot be loaded',
    async (lang) => {
      vi.spyOn(console, 'error').mockReturnValue();
      const { harness } = await open(lang, { 'school/ar': offline(), 'school/en': offline() });
      expect(harness.routeNativeElement?.tagName).toBe('APP-PAGE');
    },
  );

  it('follows a change of the language on an open page', async () => {
    const { harness, transloco } = await open('ar', {
      'school/ar': of({ title: 'المدرسة' }),
      'school/en': of({ title: 'School' }),
    });
    expect(harness.routeNativeElement?.textContent).toBe('المدرسة');
    transloco.setActiveLang('en');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toBe('School');
  });
});
