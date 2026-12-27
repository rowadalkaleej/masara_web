import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { countText } from './setting-text';

/** `{{ 3 | iepCount: 'iep.sessionCount' }}`: "3 sessions", in the plural form of the language. */
@Pipe({ name: 'iepCount', pure: false })
export class IepCountPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform(n: number, textKey: string): string {
    return countText(textKey, n, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }
}
