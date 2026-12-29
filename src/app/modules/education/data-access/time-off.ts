import { Signal, computed, inject } from '@angular/core';
import { AuthService } from '@core';
import { P } from './permissions';

/** Who is off: the whole branch, which is a Day off, or one person, which is an absence. Also the name of their translations. */
export type TimeOffKind = 'daysOff' | 'absences';

/** What the user may add in the active branch: each kind has its own permission. Call it in an injection context. */
export function timeOffKinds(): Signal<TimeOffKind[]> {
  const auth = inject(AuthService);
  return computed(() => [
    ...(auth.hasPermission(P.branchCalendarManage) ? (['daysOff'] as const) : []),
    ...(auth.hasPermission(P.absencesManage) ? (['absences'] as const) : []),
  ]);
}
