import { inject } from '@angular/core';
import { ApiError, LanguageService, NotificationService } from '@core';
import { ConfirmService, personName } from '@shared';
import { firstValueFrom } from 'rxjs';
import { ErasureApi } from '../data-access/erasure.api';
import { StudentInBranch } from '../data-access/models';
import { isolate } from './erasure-ui';
import { studentsErrorKey } from './student-ui';

/** Asks, and lifts the hold of a student. False when it was not to be. Call it in an injection context. */
export function holdLifter() {
  const api = inject(ErasureApi);
  const confirm = inject(ConfirmService);
  const language = inject(LanguageService);
  const notifications = inject(NotificationService);
  return async (
    student: StudentInBranch,
    nameAr: string,
    nameEn: string | null,
  ): Promise<boolean> => {
    const ok = await confirm.ask({
      titleKey: 'students.erasure.hold.liftTitle',
      messageKey: 'students.erasure.hold.liftMessage',
      params: { name: isolate(personName(language.code(), nameAr, nameEn)) },
      acceptKey: 'students.erasure.hold.lift',
    });
    if (!ok) return false;
    try {
      await firstValueFrom(api.liftHold(student), { defaultValue: undefined });
      notifications.success('students.erasure.hold.lifted');
    } catch (e) {
      const key = studentsErrorKey(e as ApiError);
      if (key) notifications.error(key);
    }
    return true;
  };
}
