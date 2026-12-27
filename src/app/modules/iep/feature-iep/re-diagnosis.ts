import { EnvironmentInjector, inject } from '@angular/core';
import { loadReDiagnosisStarter } from '@modules/diagnosis';
import { iepErrorKey } from '../data-access/iep.store';

/**
 * Opens the dialog of Diagnosis that starts a re-diagnosis of a student. Nothing starts before that is confirmed there.
 * `refused` gets the message key when it could not be opened or was refused. Call it in an injection context.
 */
export function reDiagnosisOpener(): (
  studentId: string,
  refused: (messageKey: string | null) => void,
) => Promise<void> {
  // Of the route: the part that asked can be gone when the code has loaded.
  const injector = inject(EnvironmentInjector);
  return async (studentId, refused) => {
    try {
      const starter = injector.get(await loadReDiagnosisStarter());
      starter.start(studentId, null).subscribe((error) => refused(iepErrorKey(error)));
    } catch {
      refused('iep.ending.reDiagnosis.failed');
    }
  };
}
