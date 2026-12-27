import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { NOTE_MAX } from '../data-access/models';
import { textControl } from './controls';
import { DialogFrame } from './dialog-frame';
import { closesByButtonOnly } from './iep-dialog';
import { END_TITLE } from './iep-titles';
import { WrittenField } from './section-form';

/**
 * Ends a Draft or an Active IEP as Cancelled, with a reason. No button of it says only "Cancel", which closes every other dialog
 * and changes nothing. It closes with the id of the place on the page to go to.
 */
@Component({
  selector: 'app-cancel-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DialogFrame, WrittenField],
  template: `
    <app-dialog-frame
      titleKey="iep.ending.cancel.title"
      sendKey="iep.ending.cancel.send"
      dismissKey="iep.ending.keep"
      [danger]="true"
      [error]="error()"
      (sent)="cancel()"
    >
      <p>{{ 'iep.ending.cancel.whatItDoes' | transloco }}</p>
      @if (store.iep()?.status === 'Active') {
        <p>{{ 'iep.ending.plannedNotHeld' | transloco }}</p>
        <p>{{ 'iep.ending.unfinishedStay' | transloco }}</p>
      }
      @if (store.iep()?.canDelete) {
        <p>{{ 'iep.ending.cancel.orDelete' | transloco }}</p>
      }
      <app-written-field
        [label]="'iep.actions.reason' | transloco"
        inputId="cancel-reason"
        [control]="reason"
        [max]="max"
        [required]="true"
        [rows]="3"
      />
    </app-dialog-frame>
  `,
  styles: 'p { margin: 0 0 16px; }',
})
export class CancelDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<CancelDialog, string>>(MatDialogRef);
  protected readonly store = inject(IepStore);

  protected readonly max = NOTE_MAX;
  protected readonly error = signal<string | null>(null);
  protected readonly reason = textControl(NOTE_MAX);

  constructor() {
    closesByButtonOnly(this.ref, this.reason);
    // It is Cancelled now, or the page behind says why it can no longer be.
    effect(() => {
      if (!this.store.iep()?.canCancel) this.ref.close(END_TITLE);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.reason.dirty;
  }

  protected cancel(): void {
    this.reason.markAsTouched();
    if (this.reason.invalid) return;
    this.error.set(null);
    this.store.save((iep) => this.api.cancel(iep, this.reason.value.trim()), {
      saidKey: 'iep.ending.cancel.done',
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.canCancel,
    });
  }
}
