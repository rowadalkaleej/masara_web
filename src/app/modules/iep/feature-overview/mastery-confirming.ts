import { Injectable, inject, signal } from '@angular/core';
import { ApiError, LanguageService, NotificationService } from '@core';
import { ConfirmService, localText } from '@shared';
import { switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { CONFLICT, iepErrorKey } from '../data-access/iep.store';
import { OverviewReason } from '../data-access/overview-models';

/** The texts for these speak of what is typed on the page of the IEP. Nothing is typed here. */
const HERE: Record<string, string> = {
  [CONFLICT]: 'iep.overview.changedMeanwhile',
  'iep.objectives.mastery_reason_needed': 'iep.overview.ruleNotMet',
};

/** Confirms a mastery where its reason stands. Provided by the overview, which reads itself again after each answer. */
@Injectable()
export class MasteryConfirming {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);

  readonly busy = signal(false);
  /** Why the last one was refused; null when it was not. */
  readonly error = signal<string | null>(null);
  /** Counts the answers. What was read before the last one is out of date. */
  readonly answers = signal(0);

  /** @param reason A met mastery rule, with its ids. */
  async ask({ iepId, subjectId, objective }: OverviewReason): Promise<void> {
    if (this.busy()) return;
    this.error.set(null);
    const sure = await this.confirm.ask({
      titleKey: 'iep.actions.confirm.title',
      messageKey: 'iep.actions.confirm.message',
      params: { name: localText(this.language.code(), objective) },
      acceptKey: 'iep.actions.confirm.open',
    });
    if (!sure) return;
    this.busy.set(true);
    // Read for its version: what somebody changes from now on is not overwritten.
    this.api
      .iep(iepId!)
      .pipe(switchMap((iep) => this.api.masterObjective(iep, subjectId!, null)))
      .subscribe({
        next: () => {
          this.notifications.success('iep.saved');
          this.answered(null);
        },
        error: (e: ApiError) => this.answered(HERE[e.code] ?? iepErrorKey(e)),
      });
  }

  private answered(error: string | null): void {
    this.busy.set(false);
    this.error.set(error);
    this.answers.update((n) => n + 1);
  }
}
