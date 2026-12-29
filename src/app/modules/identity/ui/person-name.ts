import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { personName } from '@modules/students';
import { AppointmentPerson } from '../data-access/models';

/** `{{ appointment.appointedBy | personName }}`. Follows the language. */
@Pipe({ name: 'personName', pure: false })
export class PersonNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform({ fullName, fullNameEn }: AppointmentPerson): string {
    return personName(this.language.code(), fullName, fullNameEn);
  }
}
