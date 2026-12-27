import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { localText } from '@shared';
import { SentText } from '../data-access/models';

/** The text in the language of the reader, or in the other one when it was not written in theirs. */
@Pipe({ name: 'sentText', pure: false })
export class SentTextPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(text: SentText): string {
    return localText(this.language.code(), text);
  }
}
