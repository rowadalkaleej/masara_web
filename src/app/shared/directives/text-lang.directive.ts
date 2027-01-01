import { AfterViewChecked, Directive, ElementRef, effect, inject } from '@angular/core';
import { LanguageCode, LanguageService } from '@core';

/** The language whose letters a text has; null for one with both, or with none, such as a number. */
function languageOf(text: string): LanguageCode | null {
  const [isArabic, isLatin] = [/\p{Script=Arabic}/u.test(text), /\p{Script=Latin}/u.test(text)];
  if (isArabic === isLatin) return null;
  return isArabic ? 'ar' : 'en';
}

/**
 * Marks a text in the other language than the page with `lang`, so that a screen reader reads it
 * with the right voice. It goes by the letters, because a name can be there in one language only.
 */
@Directive({ selector: '[appTextLang]' })
export class TextLangDirective implements AfterViewChecked {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly language = inject(LanguageService);

  constructor() {
    // The page can change its language and leave the text as it is.
    effect(() => this.mark(this.language.code()));
  }

  ngAfterViewChecked(): void {
    this.mark(this.language.code());
  }

  private mark(page: LanguageCode): void {
    const own = languageOf(this.element.textContent);
    if (own && own !== page) this.element.lang = own;
    else this.element.removeAttribute('lang');
  }
}
