import { Injector } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoService } from '@jsverse/transloco';
import { loadTexts } from '@core';
import { firstValueFrom } from 'rxjs';
import { AskForReport } from './ask-for-report';

/** For the page of another module, which has the texts of that one only. A guardian asks there for a progress report of their child. */
export async function openReportRequest(injector: Injector, studentId: string): Promise<void> {
  await firstValueFrom(loadTexts(injector.get(TranslocoService), 'conversations'));
  injector.get(MatDialog).open<AskForReport, string>(AskForReport, {
    width: '32rem',
    maxWidth: 'calc(100vw - 32px)',
    // A click outside must not lose what was typed.
    disableClose: true,
    data: studentId,
  });
}
