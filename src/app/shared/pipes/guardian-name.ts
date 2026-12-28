import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';

interface Names {
  fullName: string;
  fullNameEn?: string | null;
}

/**
 * The name of somebody who can be a guardian, the English one in English when there is one. The API gives nobody (null) for a guardian
 * whose account was erased since, and then it says that. Call it in an injection context.
 */
export function guardianNames(): (who: Names | null) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  return (who) => {
    const isEnglish = language.code() === 'en';
    if (!who) return transloco.translate('common.formerGuardian');
    return (isEnglish && who.fullNameEn) || who.fullName;
  };
}

/** `{{ opening.guardian | guardianName }}` */
@Pipe({ name: 'guardianName', pure: false })
export class GuardianNamePipe implements PipeTransform {
  private readonly nameOf = guardianNames();
  transform(who: Names | null): string {
    return this.nameOf(who);
  }
}
