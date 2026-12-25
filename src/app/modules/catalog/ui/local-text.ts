import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { LocalizedText } from '../data-access/catalog.api';

/**
 * `{{ text | localText }}`: a text in the current language, or in the other when it was written in that one only.
 * Impure so it follows a language switch.
 */
@Pipe({ name: 'localText', pure: false })
export class LocalTextPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: LocalizedText | null | undefined): string {
    const [first, second] =
      this.language.code() === 'ar' ? [value?.ar, value?.en] : [value?.en, value?.ar];
    return first || second || '';
  }
}
