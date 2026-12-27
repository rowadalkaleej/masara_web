import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { fieldText } from './setting-text';

/** `{{ view.parts.join(',') | iepField: 'guardianView' }}`: a value in words, by the name that the history has for it. */
@Pipe({ name: 'iepField', pure: false })
export class FieldTextPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform(value: string | null, field: string): string {
    return fieldText(field, value, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }
}
