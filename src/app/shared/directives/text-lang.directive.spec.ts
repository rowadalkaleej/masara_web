import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LanguageCode, LanguageService } from '@core';
import { TextLangDirective } from './text-lang.directive';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatAutocomplete, MatAutocompleteTrigger, MatOption, MatSelect, TextLangDirective],
  template: `
    <bdi id="plain">{{ name() }}</bdi>
    <bdi id="inner">
      @if (isShown()) {
        <span>{{ late() }}</span>
      } @else {
        —
      }
    </bdi>
    <bdi id="code" dir="ltr">{{ name() }}</bdi>
    <bdi id="given" lang="ar">{{ name() }}</bdi>
    <mat-select id="select" [value]="1" placeholder="Choose">
      <mat-option [value]="1">{{ name() }}</mat-option>
    </mat-select>
    <input id="picked" [matAutocomplete]="auto" [value]="name()" />
    <mat-autocomplete #auto="matAutocomplete" />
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
    // The letters of a number, as that of a student, say nothing about the name beside it.
    ['en', 'سارة · \u2066RA-2026-001\u2069', 'ar'],
    ['ar', 'RA-2026-001', null],
    ['en', 'يحكي قصة · A_LONG_CODE', 'ar'],
    ['ar', 'SARA', 'en'],
    // So does the letter of a class, and a number that stands against a name takes nothing away from it.
    ['en', 'فصل A', 'ar'],
    ['en', 'فصل AB', 'ar'],
    ['en', 'فصل1', 'ar'],
    ['en', 'فصل A1', 'ar'],
    // Also in small letters, where the name has the other ones.
    ['en', 'خالد myddx2wa', 'ar'],
    ['en', 'خالد x2 Sara', null],
    ['ar', 'Sara x2', 'en'],
    ['ar', 'Class1', 'en'],
    ['ar', 'A1', null],
  ])('on a page in %s, "%s" is marked as %s', async (page, name, lang) => {
    const { langOf } = await open(page, name);
    expect(langOf()).toBe(lang);
  });

  it('leaves a code alone, and a text whose language is said', async () => {
    const { langOf } = await open('en', 'سارة');
    expect(langOf('code')).toBeNull();
    expect(langOf('given')).toBe('ar');
  });

  it.each(['select', 'picked'])('marks what is chosen in a field: %s', async (id) => {
    const { fixture, names, langOf } = await open('en', 'سارة');
    expect(langOf(id)).toBe('ar');
    names.name.set('Mona');
    await fixture.whenStable();
    expect(langOf(id)).toBeNull();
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

  it('leaves the element alone while neither the text nor the page changes', async () => {
    const { fixture, names } = await open('en', 'Sara');
    const element = (fixture.nativeElement as HTMLElement).querySelector('#plain')!;
    const removed = vi.spyOn(element, 'removeAttribute');
    names.isShown.set(true);
    await fixture.whenStable();
    expect(removed).not.toHaveBeenCalled();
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
