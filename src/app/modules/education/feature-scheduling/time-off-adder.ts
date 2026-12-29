import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { NotificationService } from '@core';
import { firstValueFrom } from 'rxjs';
import { TimeOffKind } from '../data-access/time-off';
import { TimeOffDialog, TimeOffDialogData } from './time-off-dialog';

/** Adds a Day off or an absence, from the scheduling settings and from the Class Schedule. */
@Injectable({ providedIn: 'root' })
export class TimeOffAdder {
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  /** Opens the dialog, and answers with what was added, or with nothing when the user cancelled. */
  async add(branchId: string, kinds: readonly TimeOffKind[]): Promise<TimeOffKind | undefined> {
    const ref = this.dialog.open<TimeOffDialog, TimeOffDialogData, TimeOffKind>(TimeOffDialog, {
      data: { branchId, kinds },
      width: '36rem',
      maxWidth: 'calc(100vw - 32px)',
    });
    const added = await firstValueFrom(ref.afterClosed());
    if (added) this.notifications.success(`education.scheduling.${added}.added`);
    return added;
  }
}
