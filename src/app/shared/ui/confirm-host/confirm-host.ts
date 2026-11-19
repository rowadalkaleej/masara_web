import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { ConfirmService } from './confirm.service';

/** Renders `ConfirmService` dialogs. Placed once, in the shell. */
@Component({
  selector: 'app-confirm-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDialog],
  providers: [
    { provide: ConfirmationService, useFactory: () => inject(ConfirmService).confirmation },
  ],
  template: `<p-confirmdialog [style]="{ width: '28rem' }" />`,
})
export class ConfirmHost {}
