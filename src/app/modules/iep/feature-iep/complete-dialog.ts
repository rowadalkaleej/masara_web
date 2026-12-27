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
import { PlaceList } from './place-list';
import { placeOfUnfinished, waitingOf } from './unfinished';

export interface CompleteResult {
  /** The id of the place on the page to go to. */
  place: string;
  canStartReDiagnosis: boolean;
}

/** Completes an Active IEP by hand. While something waits for a Supervisor it only leads to where that is decided. */
@Component({
  selector: 'app-complete-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DialogFrame, PlaceList],
  template: `
    <app-dialog-frame
      titleKey="iep.ending.complete.title"
      sendKey="iep.ending.complete.send"
      dismissKey="iep.ending.keep"
      [error]="error()"
      [blockedKey]="waiting().length ? 'iep.ending.complete.blocked' : null"
      (sent)="complete()"
    >
      <p>{{ 'iep.ending.complete.whatItDoes' | transloco }}</p>
      @if (waiting().length) {
        <h3>{{ 'iep.ending.complete.decideFirst' | transloco }}</h3>
        <app-place-list [places]="waiting()" (lead)="leave($event)" />
      }
    </app-dialog-frame>
  `,
  styles: [IEP_STYLES, 'p { margin: 0 0 16px; }'],
})
export class CompleteDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<CompleteDialog, CompleteResult>>(MatDialogRef);
  private readonly store = inject(IepStore);

  protected readonly error = signal<string | null>(null);
  /** What a refusal named, and of which IEP. It holds until the IEP was read again. */
  private readonly named = signal<{ iep: Iep; waiting: IepUnfinished[] } | null>(null);
  protected readonly waiting = computed(() => {
    const iep = this.store.iep();
    const named = this.named();
    if (!iep) return [];
    return (named?.iep === iep ? named.waiting : waitingOf(iep)).map(placeOfUnfinished);
  });
  private canStartReDiagnosis = false;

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
    this.ref.close({ place, canStartReDiagnosis: this.canStartReDiagnosis });
  }

  protected complete(): void {
    if (this.waiting().length) return;
    this.error.set(null);
    this.store.save(
      (iep) =>
        this.api.complete(iep).pipe(
          map((answer) => {
            this.canStartReDiagnosis = answer.canStartReDiagnosis;
            return answer.iep;
          }),
        ),
      {
        saidKey: 'iep.ending.complete.done',
        refused: (key, { code, args }) => {
          const iep = this.store.iep();
          if (iep && code === 'iep.completion.waiting') {
            this.named.set({ iep, waiting: (args?.['waiting'] ?? []) as IepUnfinished[] });
          }
          this.error.set(key);
        },
        stillShown: (iep) => iep.canComplete,
      },
    );
  }
}
