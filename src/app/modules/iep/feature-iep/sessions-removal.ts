import { inject } from '@angular/core';
import { ApiError, LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { ConfirmService, appDateText, listText } from '@shared';
import { Observable } from 'rxjs';
import { ConfirmedDays } from '../data-access/iep.api';
import { AfterSave, IepStore, REMOVES_DAYS } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { isolated } from '../ui/iep-ui';
import { sessionsText } from '../ui/setting-text';

/**
 * Saves a change that can leave a service with fewer sessions. One that lowers no total can too: after a start was undone, a service
 * can have more sessions than its total until the next edit. When some with a day would go, it names them and asks. A yes sends
 * the same change with their days, and a no leaves the form as it was. Create it in an injection context.
 */
export class SessionsRemoval {
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly store = inject(IepStore);
  private readonly transloco = inject(TranslocoService);
  private readonly dateText = appDateText();

  /** @param send Sends the days that were confirmed along. Before the question there are none. */
  save(
    send: (iep: Iep, confirmed?: ConfirmedDays) => Observable<Iep>,
    then: AfterSave,
    confirmed?: ConfirmedDays,
  ): void {
    this.store.save((iep) => send(iep, confirmed), {
      ...then,
      refused: (key, error) => {
        if (error.code === REMOVES_DAYS) void this.ask(error, send, then, !!confirmed);
        else then.refused(key, error);
      },
    });
  }

  private async ask(
    { args }: ApiError,
    send: (iep: Iep, confirmed?: ConfirmedDays) => Observable<Iep>,
    then: AfterSave,
    isAsked: boolean,
  ): Promise<void> {
    const days = (args?.['days'] ?? []) as string[];
    const sure = await this.confirm.ask({
      titleKey: 'iep.sessions.removal.title',
      // The days that were confirmed are no longer all of them.
      messageKey: `iep.sessions.removal.${isAsked ? 'again' : 'message'}`,
      params: { sessions: this.sessions(days.length), days: this.inWords(days) },
      acceptKey: 'iep.sessions.removal.accept',
      cancelKey: 'iep.sessions.removal.keep',
      danger: true,
    });
    if (sure) this.save(send, then, days);
  }

  /** Each day once, with how many sessions it has when there are several. */
  private inWords(days: readonly string[]): string {
    const counts = new Map<string, number>();
    for (const day of days) counts.set(day, (counts.get(day) ?? 0) + 1);
    const texts = [...counts].map(([day, n]) => {
      const text = isolated(this.dateText(day));
      return n > 1 ? `${text} (${this.sessions(n)})` : text;
    });
    return listText(texts, this.language.code());
  }

  private sessions(n: number): string {
    return sessionsText(n, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }
}
