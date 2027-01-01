import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Sentence, markNames } from './sentence';

describe('a sentence with names in it', () => {
  async function open(inputs: Record<string, unknown>) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: { added: 'Added by {{name}}, {{n}} times' },
            ar: { added: 'أضافه {{name}}، {{n}} مرات' },
          },
          translocoConfig: {
            availableLangs: ['en', 'ar'],
            defaultLang: 'en',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
    });
    const language = TestBed.inject(LanguageService);
    await language.use('en');
    const fixture = TestBed.createComponent(Sentence);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      ...{ el, fixture, language },
      names: () => [...el.querySelectorAll('bdi')].map((b) => [b.textContent, b.lang]),
    };
  }

  it('has each name as an element of its own, with its language', async () => {
    const { el, names, language, fixture } = await open({
      key: 'added',
      params: { name: 'سارة', n: 2 },
    });
    expect(el.textContent).toBe('Added by سارة, 2 times');
    expect(names()).toEqual([['سارة', 'ar']]);
    await language.use('ar');
    await fixture.whenStable();
    expect(el.textContent).toBe('أضافه سارة، 2 مرات');
    expect(names()).toEqual([['سارة', '']]);
  });

  it('finds the names of a text that is put together in code', async () => {
    const { el, names } = await open({ text: 'Welcome, \u2068منى\u2069 (\u2066A-1\u2069)' });
    expect(el.textContent).toBe('Welcome, \u2068منى\u2069 (\u2066A-1\u2069)');
    expect(names()).toEqual([['\u2068منى\u2069', 'ar']]);
  });

  it('marks each name of a list by itself, and not the word between them', async () => {
    const { el, names } = await open({
      key: 'added',
      params: { name: '\u2068منى\u2069 and \u2068سارة\u2069', n: 1 },
    });
    expect(el.textContent).toBe('Added by \u2068منى\u2069 and \u2068سارة\u2069, 1 times');
    expect(names()).toEqual([
      ['\u2068منى\u2069', 'ar'],
      ['\u2068سارة\u2069', 'ar'],
    ]);
  });

  it('marks nothing but texts', () => {
    expect(markNames({ n: 2, none: '', missing: null })).toEqual({ n: 2, none: '', missing: null });
  });
});
