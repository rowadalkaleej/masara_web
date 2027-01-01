import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LanguageCode, LanguageService } from '@core';
import { TextLangDirective } from './text-lang.directive';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TextLangDirective],
  template: `
    <bdi id="plain" appTextLang>{{ name() }}</bdi>
    <p id="inner" appTextLang>
      @if (isShown()) {
        <span>{{ late() }}</span>
      } @else {
        —
      }
    </p>
  `,
})
class Names {
  readonly name = signal('');
  readonly isShown = signal(false);
  readonly late = signal('سارة');
}

describe('the language of a text', () => {
  async function open(page: LanguageCode, name: string) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, ar: {} },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
        }),
      ],
    });
    const language = TestBed.inject(LanguageService);
    await language.use(page);
    const fixture = TestBed.createComponent(Names);
    fixture.componentInstance.name.set(name);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      ...{ fixture, language, names: fixture.componentInstance },
      langOf: (id = 'plain') => el.querySelector(`#${id}`)!.getAttribute('lang'),
    };
  }

  it.each<[LanguageCode, string, string | null]>([
    ['en', 'سارة العتيبي', 'ar'],
    ['ar', 'Sara Al-Otaibi', 'en'],
    ['en', 'Sara Al-Otaibi', null],
    ['ar', 'سارة العتيبي', null],
    // A screen reader reads numbers and signs in the language around them.
    ['ar', '1447 · 12/3', null],
    ['en', '', null],
    // No voice fits all of it.
    ['en', 'سارة · Sara', null],
    ['ar', 'سارة · Sara', null],
  ])('on a page in %s, "%s" is marked as %s', async (page, name, lang) => {
    const { langOf } = await open(page, name);
    expect(langOf()).toBe(lang);
  });

  it('keeps up with the text', async () => {
    const { fixture, names, langOf } = await open('en', 'Sara');
    names.name.set('سارة');
    await fixture.whenStable();
    expect(langOf()).toBe('ar');
    names.name.set('Mona');
    await fixture.whenStable();
    expect(langOf()).toBeNull();
  });

  it('keeps up with a part of the text that comes later', async () => {
    const { fixture, names, langOf } = await open('en', '');
    expect(langOf('inner')).toBeNull();
    names.isShown.set(true);
    await fixture.whenStable();
    expect(langOf('inner')).toBe('ar');
    names.late.set('Mona');
    await fixture.whenStable();
    expect(langOf('inner')).toBeNull();
  });

  it('keeps up with the language of the page', async () => {
    const { fixture, language, langOf } = await open('en', 'سارة');
    await language.use('ar');
    await fixture.whenStable();
    expect(langOf()).toBeNull();
    await language.use('en');
    await fixture.whenStable();
    expect(langOf()).toBe('ar');
  });
});
