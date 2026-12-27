import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from './iep.api';
import { iepErrorKey } from './iep.store';
import { Iep } from './models';

/** Why something was refused, and the Draft that is there already when that is the reason. */
export interface DraftRefusal {
  key: string;
  draftIepId: string | null;
}

/**
 * The two ways in which a Supervisor has a Draft made: the next IEP from the Active one, and a new Draft from the last approved
 * diagnosis. Both ask first, and open the Draft at once. Provided by the page that offers them, which shows the `refusal`.
 */
@Injectable()
export class NewDrafts {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  readonly making = signal(false);
  readonly refusal = signal<DraftRefusal | null>(null);

  /** @param outdated Called when what the page shows is no longer true. */
  prepareNext(iepId: string, outdated: () => void): Promise<void> {
    return this.make('iep.next.prepare', () => this.api.prepareNext(iepId), outdated);
  }

  /** @param outdated As above. */
  fromDiagnosis(studentId: string, outdated: () => void): Promise<void> {
    return this.make('iep.list.newDraft', () => this.api.makeDraft(studentId), outdated);
  }

  private async make(
    texts: string,
    send: () => Observable<Iep>,
    outdated: () => void,
  ): Promise<void> {
    const sure = await this.confirm.ask({
      titleKey: `${texts}.title`,
      messageKey: `${texts}.message`,
      acceptKey: `${texts}.send`,
    });
    if (!sure || this.making()) return;
    this.making.set(true);
    this.refusal.set(null);
    send()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ id }) => {
          this.notifications.success(`${texts}.done`);
          void this.router.navigate(['/iep/ieps', id]).then((left) => {
            this.making.set(false);
            // Whoever stays with something unsaved has the Draft all the same.
            if (!left) outdated();
          });
        },
        error: (e: ApiError) => {
          this.making.set(false);
          const key = iepErrorKey(e);
          const draftIepId = (e.args?.['draftIepId'] ?? null) as string | null;
          this.refusal.set(key ? { key, draftIepId } : null);
          if (e.code.startsWith('iep.')) outdated();
        },
      });
  }
}
