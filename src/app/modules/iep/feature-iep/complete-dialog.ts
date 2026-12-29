import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { map } from 'rxjs';
import { IepUnfinished } from '../data-access/ending-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { IEP_STYLES } from '../ui/iep-ui';
import { DialogFrame } from './dialog-frame';
import { END_TITLE } from './iep-titles';
import { Place, PlaceList } from './place-list';
import { isOfSession, placeOfUnfinished, waitingOf } from './unfinished';

export interface CompleteResult {
  /** The id of the place on the page to go to. */
  place: string;
  /** False when it only leads to a place, or somebody else ended the IEP. */
  isDone: boolean;
}

/**
 * Completes an Active IEP by hand. While something waits for a Supervisor it only leads to where that is decided. The sessions that
 * nobody finished are named by the API when it is asked: then the Supervisor waits for them, or ends the IEP all the same.
 */
@Component({
  selector: 'app-complete-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DialogFrame, PlaceList],
  template: `
    <app-dialog-frame
      titleKey="iep.ending.complete.title"
      [sendKey]="unfinished().length ? 'iep.ending.complete.endAnyway' : 'iep.ending.complete.send'"
      [dismissKey]="unfinished().length ? 'iep.ending.complete.wait' : 'iep.ending.keep'"
      [error]="error()"
      [blockedKey]="isBlocked() ? 'iep.ending.complete.blocked' : null"
      (sent)="complete()"
    >
      <p>{{ 'iep.ending.complete.whatItDoes' | transloco }}</p>
      <p>{{ 'iep.ending.plannedNotHeld' | transloco }}</p>
      @if (waiting().length) {
        <h3>{{ 'iep.ending.complete.decideFirst' | transloco }}</h3>
        <app-place-list [places]="waiting()" (lead)="leave($event)" />
      }
      @if (unfinished().length) {
        <h3>{{ 'iep.ending.complete.unfinished' | transloco }}</h3>
        <app-place-list class="unfinished" [places]="unfinished()" />
        <p>{{ 'iep.ending.unfinishedStay' | transloco }}</p>
      }
    </app-dialog-frame>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 16px;
      }
      .unfinished {
        display: block;
        margin-block-end: 12px;
      }
    `,
  ],
})
export class CompleteDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<CompleteDialog, CompleteResult>>(MatDialogRef);
  private readonly store = inject(IepStore);

  protected readonly error = signal<string | null>(null);
  /** What a refusal named, and of which IEP. It holds until the IEP was read again. */
  private readonly named = signal<{ iep: Iep; waiting: IepUnfinished[] } | null>(null);
  /** What the IEP itself says, or the refusal until then. While there is any the button is off. */
  private readonly known = computed(() => {
    const iep = this.store.iep();
    const named = this.named();
    if (!iep) return [];
    return named?.iep === iep ? named.waiting : waitingOf(iep);
  });
  protected readonly isBlocked = computed(() => this.known().length > 0);
  /**
   * The IEP does not say whether a change of a session, or the removal of a file, still waits. So one that was named stays to be read,
   * and holds nothing back.
   */
  protected readonly waiting = computed(() => {
    const ofSessions = this.named()?.waiting.filter(isOfSession) ?? [];
    return [...this.known().filter((w) => !isOfSession(w)), ...ofSessions].map(placeOfUnfinished);
  });
  /** The Draft and Incomplete sessions that refused it. */
  protected readonly unfinished = signal<Place[]>([]);
  private isDone = false;

  constructor() {
    // It is Completed now, or the page behind says why it can no longer be.
    effect(() => {
      if (!this.store.iep()?.canComplete) this.leave(END_TITLE);
    });
  }

  hasUnsavedChanges(): boolean {
    return false;
  }

  protected leave(place: string): void {
    this.ref.close({ place, isDone: this.isDone });
  }

  protected complete(): void {
    if (this.isBlocked()) return;
    this.error.set(null);
    const endAnyway = this.unfinished().length > 0;
    this.store.save((iep) => this.api.complete(iep, endAnyway).pipe(map((answer) => answer.iep)), {
      done: () => (this.isDone = true),
      saidKey: 'iep.ending.complete.done',
      refused: (key, { code, args }) => {
        this.error.set(key);
        // Without an answer about the IEP the lists are as true as before.
        if (!code.startsWith('iep.')) return;
        const iep = this.store.iep();
        const waiting = (args?.['waiting'] ?? []) as IepUnfinished[];
        const unfinished = (args?.['unfinished'] ?? []) as IepUnfinished[];
        this.named.set(iep && waiting.length ? { iep, waiting } : null);
        this.unfinished.set(unfinished.map(placeOfUnfinished));
      },
      stillShown: (iep) => iep.canComplete,
    });
  }
}
