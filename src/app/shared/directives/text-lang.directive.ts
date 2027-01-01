import { AfterViewChecked, Directive, ElementRef, effect, inject } from '@angular/core';
import { LanguageCode, LanguageService } from '@core';

/** A code with digits, such as the number of a student. It is read alike in both languages. */
const NUMBER = /(?<![\p{L}\d])[A-Z\d_-]*\d[A-Z\d_-]*(?!\p{L})/gu;
/** A code such as `IEP`, `A_LONG_CODE` or the letter of a class. Beside a name it says nothing about its language. */
const CODE = /(?<!\p{L})[A-Z][A-Z_-]*(?!\p{L})/gu;
/** A code with digits in any letters, such as `x2wa`. It counts as one only beside Arabic, because `Class1` alone is a name. */
const ANY_NUMBER = /(?<![\p{L}\d])[\p{Script=Latin}\d_-]*\d[\p{Script=Latin}\d_-]*(?!\p{L})/gu;

const scripts = (text: string) =>
  [/\p{Script=Arabic}/u, /\p{Script=Latin}/u].map((s) => s.test(text));

/** The language whose letters a text has; null for one with both, or with none, such as a number. */
function languageOf(text: string): LanguageCode | null {
  const words = text.replace(NUMBER, '');
  let [isArabic, isLatin] = scripts(words);
  if (isArabic && isLatin)
    [isArabic, isLatin] = scripts(words.replace(CODE, '').replace(ANY_NUMBER, ''));
  if (isArabic === isLatin) return null;
  return isArabic ? 'ar' : 'en';
}

/**
 * Marks a name in the other language than the page with `lang`, so that a screen reader reads it with the right voice: each `<bdi>`, and
 * what is chosen in a select or a field that searches. It goes by the letters, because a name can be there in one language only. A `<bdi>`
 * with a `dir` holds a code or a number, and one with a `lang` says its language itself. ESLint asks for this directive.
 */
@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector -- it belongs to every name, which has no other mark
  selector: 'bdi:not([dir]):not([lang]), mat-select, input[matAutocomplete]',
})
export class TextLangDirective implements AfterViewChecked {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly language = inject(LanguageService);
  private marked: { text: string; page: LanguageCode } | null = null;

  constructor() {
    // The page can change its language and leave the text as it is.
    effect(() => this.mark(this.language.code()));
  }

  ngAfterViewChecked(): void {
    this.mark(this.language.code());
  }

  private mark(page: LanguageCode): void {
    const { element } = this;
    const text = element instanceof HTMLInputElement ? element.value : element.textContent;
    // Most checks change neither.
    if (text === this.marked?.text && page === this.marked.page) return;
    this.marked = { text, page };
    const own = languageOf(text);
    if (own && own !== page) element.lang = own;
    else element.removeAttribute('lang');
  }
}
