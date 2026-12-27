import { inject, signal } from '@angular/core';
import { LanguageService } from '@core';
import { ConfirmService, localName } from '@shared';
import { Observable } from 'rxjs';
import { IepStore } from '../data-access/iep.store';
import { Iep, IepEntry } from '../data-access/models';

/**
 * Takes an entry of the catalog off the IEP again, after a question that names it: a service, an accommodation or a session
 * form. Create it in an injection context.
 */
export class EntryRemoval {
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly store = inject(IepStore);
  private readonly refused = signal<string | null>(null);
  /** Why it is still there. */
  readonly error = this.refused.asReadonly();

  /**
   * @param textKey Where the title and the message of the question are.
   * @param then `params` are for the message, beside the `name`. `done` takes the focus elsewhere, because the button goes.
   * `stillShown` tells of the IEP that was read again whether the place that shows `error` still stands.
   */
  async ask(
    { nameAr, nameEn }: IepEntry,
    textKey: string,
    remove: (iep: Iep) => Observable<Iep>,
    then: {
      params?: Record<string, unknown>;
      done: () => void;
      stillShown: (iep: Iep) => boolean;
    },
  ): Promise<void> {
    const sure = await this.confirm.ask({
      titleKey: `${textKey}.title`,
      messageKey: `${textKey}.message`,
      params: { name: localName(this.language.code(), nameAr, nameEn), ...then.params },
      acceptKey: 'common.remove',
      danger: true,
    });
    if (!sure) return;
    this.forget();
    this.store.save(remove, {
      done: then.done,
      refused: (key) => this.refused.set(key),
      stillShown: then.stillShown,
    });
  }

  /** Something else is done with the entry now. */
  forget(): void {
    this.refused.set(null);
  }
}
