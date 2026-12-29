import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { Translate } from '../definitions/definition-config';

/** A text with a number `n` in it, in the plural form of the language. `textKey` has a text for each form. */
export function countText(textKey: string, n: number, lang: string, t: Translate): string {
  return t(`${textKey}.${new Intl.PluralRules(lang).select(n)}`, { n });
}

/** `{{ 3 | countText: 'home.mySessions' }}`: "You have sessions with 3 students". */
@Pipe({ name: 'countText', pure: false })
export class CountTextPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform(n: number, textKey: string): string {
    return countText(textKey, n, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }
}
