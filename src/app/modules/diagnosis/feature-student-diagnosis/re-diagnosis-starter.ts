import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { Observable, filter, map } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { EducationalDiagnosis } from '../data-access/models';
import { DialogResult } from '../ui/diagnosis-ui';
import { StartReDiagnosisData, StartReDiagnosisDialog } from './start-re-diagnosis-dialog';

/** Starts a re-diagnosis of a student, from their diagnosis page or from an IEP that was completed. */
@Injectable({ providedIn: 'root' })
export class ReDiagnosisStarter {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  /**
   * Opens the dialog, and goes on to the new diagnosis once it started. It answers only when the API refused because the page
   * behind is out of date. `hasDueDate` is null when that page does not know it.
   */
  start(studentId: string, hasDueDate: boolean | null): Observable<ApiError> {
    return this.dialog
      .open<
        StartReDiagnosisDialog<EducationalDiagnosis>,
        StartReDiagnosisData<EducationalDiagnosis>,
        DialogResult<EducationalDiagnosis>
      >(StartReDiagnosisDialog, {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        data: {
          studentId,
          hasDueDate,
          titleKey: 'diagnosis.reDiagnosis.start.title',
          actionKey: 'diagnosis.reDiagnosis.start.confirm',
          send: (useNewVersionOf) => this.api.startReDiagnosis(studentId, useNewVersionOf),
        },
      })
      .afterClosed()
      .pipe(
        map((result) => {
          if (!result) return null;
          if ('error' in result) return result.error;
          this.notifications.success('diagnosis.reDiagnosis.start.done');
          void this.router.navigate(['/diagnosis/educational-diagnoses', result.done.id]);
          return null;
        }),
        filter((error) => error !== null),
      );
  }
}
