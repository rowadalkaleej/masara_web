import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { NOTE_MAX } from '../data-access/models';
import { KEEPS } from '../data-access/next-models';
import { textControl } from './controls';
import { DialogFrame } from './dialog-frame';
import { closesByButtonOnly } from './iep-dialog';
import { WrittenField } from './section-form';

/** `cancel`: whoever wanted to delete it would rather cancel it. `refused`: it cannot be deleted, and the page says why. */
export type DeleteResult = 'deleted' | 'cancel' | 'refused';

/** Deletes a Draft that was made by mistake, with a reason for the audit log. What keeps it is named, with the way to cancel it instead. */
@Component({
  selector: 'app-delete-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DialogFrame, MatButton, WrittenField],
  template: `
    <app-dialog-frame
      titleKey="iep.deletion.title"
      sendKey="iep.deletion.send"
      dismissKey="iep.deletion.keep"
      [danger]="true"
      [error]="error()"
      [blockedKey]="keeps() ? 'iep.deletion.blocked' : null"
      (sent)="delete()"
    >
      @if (keeps(); as list) {
        <p>{{ 'iep.deletion.has' | transloco }}</p>
        <ul>
          @for (kind of list; track kind) {
            <li>{{ 'iep.deletion.keeps.' + kind | transloco }}</li>
          }
        </ul>
        <p>{{ 'iep.deletion.cancelInstead' | transloco }}</p>
        <button matButton="outlined" type="button" (click)="ref.close('cancel')">
          {{ 'iep.ending.cancel.open' | transloco }}
        </button>
      } @else {
        <p>{{ 'iep.deletion.whatItDoes' | transloco }}</p>
        <p>{{ 'iep.deletion.orCancel' | transloco }}</p>
        <app-written-field
          [label]="'iep.actions.reason' | transloco"
          inputId="delete-reason"
          hintKey="iep.deletion.reasonHint"
          [control]="reason"
          [max]="max"
          [required]="true"
          [rows]="3"
        />
      }
    </app-dialog-frame>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    ul {
      margin: 0 0 12px;
      padding-inline-start: 24px;
    }
  `,
})
export class DeleteDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly ref = inject<MatDialogRef<DeleteDialog, DeleteResult>>(MatDialogRef);
  private readonly store = inject(IepStore);

  protected readonly max = NOTE_MAX;
  protected readonly error = signal<string | null>(null);
  protected readonly reason = textControl(NOTE_MAX);
  private readonly named = signal<readonly string[] | null>(null);
  /** What the refusal named, in words that there are: `other` for something new. */
  protected readonly keeps = computed(() => {
    const named = this.named();
    return (
      named && [...new Set(named.map((kind) => (KEEPS.some((k) => k === kind) ? kind : 'other')))]
    );
  });

  constructor() {
    closesByButtonOnly(this.ref, this.reason);
    effect(() => {
      const iep = this.store.iep();
      // What keeps it stays to read, as long as it can be cancelled instead.
      if (!iep?.canDelete && !(this.named() && iep?.canCancel)) this.ref.close('refused');
    });
  }

  hasUnsavedChanges(): boolean {
    return this.reason.dirty;
  }

  protected delete(): void {
    this.reason.markAsTouched();
    if (this.reason.invalid || this.named()) return;
    this.error.set(null);
    this.store.step((iep) => this.api.deleteDraft(iep, this.reason.value.trim()), {
      saidKey: 'iep.deletion.done',
      done: () => this.ref.close('deleted'),
      refused: (key, { code, args }) => {
        if (code === 'iep.deletion.in_use') {
          this.named.set((args?.['keeps'] ?? []) as string[]);
          // Nothing is typed any more that could be lost.
          this.reason.reset();
        }
        this.error.set(key);
      },
      stillShown: (iep) => iep.canDelete || (!!this.named() && iep.canCancel),
    });
  }
}
