import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Sentence, joinNames, listNames, markNames, named, unmarked } from './sentence';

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

  it('marks a name alone, and each name of a list by itself', async () => {
    const { el, names, fixture } = await open({ names: 'منى' });
    expect(names()).toEqual([['منى', 'ar']]);
    fixture.componentRef.setInput('names', listNames(['منى', 'Sara', 'هدى'], 'en'));
    await fixture.whenStable();
    expect(el.textContent).toBe('منى, Sara, and هدى');
    expect(names()).toEqual([
      ['منى', 'ar'],
      ['Sara', ''],
      ['هدى', 'ar'],
    ]);
    fixture.componentRef.setInput('names', joinNames(['هدى', 'A-1'], ' · '));
    await fixture.whenStable();
    expect(el.textContent).toBe('هدى · A-1');
    expect(names()).toEqual([
      ['هدى', 'ar'],
      ['A-1', ''],
    ]);
  });

  it('marks the names of a list that is put into a translated text', async () => {
    const { el, names } = await open({
      key: 'added',
      params: { name: listNames(['منى', 'سارة'], 'en'), n: 1 },
    });
    expect(el.textContent).toBe('Added by منى and سارة, 1 times');
    expect(names()).toEqual([
      ['منى', 'ar'],
      ['سارة', 'ar'],
    ]);
  });

  it('keeps what stands beside a name in a list out of its mark', async () => {
    const { el, names } = await open({
      names: listNames([`${named('منى')} (inactive)`, 'Sara'], 'en'),
    });
    expect(el.textContent).toBe('منى (inactive) and Sara');
    expect(names().map(([name]) => name)).toEqual(['منى', 'Sara']);
  });

  it('leaves an empty name out of a list, and no mark in a plain text', () => {
    expect(joinNames(['', 'Sara'], ' · ')).toBe(named('Sara'));
    expect(unmarked(listNames(['منى', 'Sara'], 'en'))).toBe('منى and Sara');
  });
});
