import { DestroyRef, inject } from '@angular/core';
import { BranchContextService, NavBadgesService } from '@core';
import { auditTime, filter } from 'rxjs';
import { LiveConnection } from './live-connection';
import { changesWaiting } from './live-events';

/** One count for a burst of events. */
const BURST_MS = 300;
/** Only a Supervisor of the active branch has this count: not the Head Supervisor, and not who only reads the inbox. */
const SUPERVISOR = 'branch_special_education_supervisor';

/**
 * While the screen is open, the menu counts again what waits for a Supervisor when others change it. Call in an injection
 * context.
 */
export function followWaitingCount(): void {
  const badges = inject(NavBadgesService);
  const context = inject(BranchContextService);
  inject(LiveConnection)
    .events(inject(DestroyRef))
    .pipe(
      filter(changesWaiting),
      filter(() => !!context.activeBranch()?.roles.some((r) => r.systemKey === SUPERVISOR)),
      // A count that is due when the screen closes is still made.
      auditTime(BURST_MS),
    )
    .subscribe(() => badges.refresh(true));
}
