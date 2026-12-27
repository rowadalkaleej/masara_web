import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NavBadgesService } from '@core';
import { IepApi } from './iep.api';
import { CONFLICT, iepErrorKey } from './iep.store';
import { PagesShown } from './pages-shown';
import { IepSession, MyStudentSessions, SessionNeedingAction } from './session-models';

/** The caller's sessions: those that need action, and by student those to come, which can be started. Provided by "My sessions". */
@Injectable()
export class MySessionsStore {
  private readonly api = inject(IepApi);
  private readonly badges = inject(NavBadgesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly needingAction = new PagesShown<SessionNeedingAction>(
    (page, size) => this.api.mySessionsNeedingAction(page, size),
    ({ session }) => session.id,
  );
  readonly students = new PagesShown<MyStudentSessions>(
    (page, size) => this.api.mySessions(page, size),
    ({ iepId }) => iepId,
  );
  /** The id of the session that is being started. */
  readonly starting = signal<string | null>(null);
  /** Why the session with this id was not started. */
  readonly refusal = signal<{ id: string; key: string } | null>(null);

  /** @param done Runs once the session is a Draft. */
  start(session: IepSession, done: () => void): void {
    if (this.starting()) return;
    this.starting.set(session.id);
    this.refusal.set(null);
    this.api
      .startSession(session)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.badges.refresh(true);
          done();
        },
        error: (e: ApiError) => {
          this.starting.set(null);
          const key = e.code === CONFLICT ? 'iep.sessions.conflict' : iepErrorKey(e);
          this.refusal.set({ id: session.id, key: key ?? 'iep.record.notReached' });
          // It was started, moved or removed meanwhile, or only the answer was lost.
          if (e.status !== 0 && e.status < 500) {
            this.students.first();
            this.needingAction.first();
          }
        },
      });
  }
}
