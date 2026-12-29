import { effect, inject, signal, untracked } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { ConfirmService, HasUnsavedChanges, listText, localText } from '@shared';
import { IepStudent } from '../data-access/models';
import { SessionRecordStore } from '../data-access/session-record.store';
import { PartDialog } from '../feature-iep/iep-dialog';
import { isolated } from '../ui/iep-ui';
import { FinishSheet, SheetResult } from './finish-sheet';
import { undoer } from './undone-text';

/** Where the focus goes on the page. */
export interface PlacesOfRecord {
  /** To the title that says where the session is now. */
  top(): void;
  /** To the first objective. */
  board(): void;
  files(): void;
  /** To the choice between two records. */
  choice(): void;
}

/**
 * What a person does with the session that they record, beside the board: the last tap back, the sheet to its end, saving it for later. It
 * outlives the board, which goes with the last step. Create it in an injection context that has the store of the session.
 */
export class RecordingSteps implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly sheet = new PartDialog<FinishSheet, IepStudent | null, SheetResult>(FinishSheet);
  private readonly store = inject(SessionRecordStore);
  private readonly transloco = inject(TranslocoService);
  private readonly undoLast = undoer();

  /** For who does not see the page: what was taken back, and when the connection goes and comes. A tap says nothing here. */
  readonly said = signal('');

  /** @param student Whom the sheet names. Null where the page is about one student. */
  constructor(
    private readonly to: PlacesOfRecord,
    private readonly student: () => IepStudent | null = () => null,
  ) {
    // It heard that something is not saved, so it hears when it is: only then, and not when the session went on without it.
    let isTold = false;
    effect(() => {
      const { failing, session, conflict, movedOn, isUnsaved } = this.store;
      if (failing()) {
        if (!isTold) untracked(() => this.say('iep.record.said.notSaved'));
        isTold = true;
      } else if (isTold && (!session() || conflict() || movedOn())) {
        isTold = false;
        this.said.set('');
      } else if (isTold && !isUnsaved()) {
        isTold = false;
        untracked(() => this.say('iep.record.said.savedAgain'));
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return this.sheet.hasUnsavedChanges();
  }

  undo(): void {
    this.said.set(this.undoLast(this.store));
  }

  async undoStart(): Promise<void> {
    if (await this.store.undoStart()) this.to.top();
  }

  finish(): void {
    this.store.stepError.set(null);
    this.sheet.open(this.student(), (result) => {
      if (this.store.conflict()) this.to.choice();
      else if (result === 'board') this.to.board();
      else if (result === 'files') this.to.files();
      else if (result === 'done') this.to.top();
    });
  }

  /** @returns Whether it is saved and no longer runs. */
  async saveForLater(): Promise<boolean> {
    // Nothing is saved before the person has chosen.
    if (this.store.conflict()) {
      this.to.choice();
      return false;
    }
    const loose = this.store.loose();
    if (loose.length) {
      const lang = this.language.code();
      const names = loose.map((o) => isolated(localText(lang, o.performance)));
      const isSure = await this.confirm.ask({
        titleKey: 'iep.record.loose.title',
        messageKey: 'iep.record.loose.message',
        params: { names: listText(names, lang) },
        acceptKey: 'iep.record.loose.accept',
        danger: true,
      });
      if (!isSure) return false;
      this.store.dropLoose();
    }
    return this.store.saveForLater();
  }

  private say(key: string): void {
    this.said.set(this.transloco.translate(key));
  }
}
