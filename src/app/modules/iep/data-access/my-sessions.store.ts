import { Injectable, inject } from '@angular/core';
import { IepApi } from './iep.api';
import { PagesShown } from './pages-shown';
import { MyStudentSessions, SessionNeedingAction } from './session-models';

/** The caller's sessions: those that need action, and by student those to come. Provided by "My sessions". */
@Injectable()
export class MySessionsStore {
  private readonly api = inject(IepApi);

  readonly needingAction = new PagesShown<SessionNeedingAction>(
    (page, size) => this.api.mySessionsNeedingAction(page, size),
    ({ session }) => session.id,
  );
  readonly students = new PagesShown<MyStudentSessions>(
    (page, size) => this.api.mySessions(page, size),
    ({ iepId }) => iepId,
  );

  /** Reads both from their first page. */
  readAgain(): void {
    this.students.first();
    this.needingAction.first();
  }
}
