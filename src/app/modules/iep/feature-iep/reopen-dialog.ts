import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LoadFailed } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { NOTE_MAX } from '../data-access/models';
import { textControl } from './controls';
import { DAY_IN_DIALOG, DayField, schoolToday } from './day-field';
import { DialogFrame } from './dialog-frame';
import { closesByButtonOnly } from './iep-dialog';
import { WrittenField } from './section-form';
import { SessionsRemoval } from './sessions-removal';

/** `refused`: it can no longer be reopened, and the store says why. */
export type ReopenResult = 'reopened' | 'refused';

/**
 * Makes a Completed or a Cancelled IEP the Active one again. It can be opened before the store has the IEP: the list of the
 * student's IEPs reads it then.
 */
@Component({
  selector: 'app-reopen-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DayField, DialogFrame, LoadFailed, WrittenField],
  template: `
    <app-dialog-frame
      titleKey="iep.reopen.title"
      sendKey="iep.reopen.send"
      dismissKey="iep.ending.keep"
      [error]="error() ?? unread()"
      [ready]="!!store.iep()"
      (sent)="reopen()"
    >
      <p>{{ 'iep.reopen.comesBack' | transloco }}</p>
      <p>{{ 'iep.reopen.sessions' | transloco }}</p>
      <p>{{ 'iep.reopen.staysRejected' | transloco }}</p>
      <p>{{ 'iep.reopen.finalReport' | transloco }}</p>
      @if (store.iep()) {
        <app-written-field
          [label]="'iep.actions.reason' | transloco"
          inputId="reopen-reason"
          [control]="form.controls.reason"
          [max]="max"
          [required]="true"
          [rows]="3"
        />
        <app-day-field
          [label]="'iep.ending.extend.next' | transloco"
          inputId="reopen-end-date"
          [control]="form.controls.endDate"
          [min]="today()"
        />
      } @else if (store.loading()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      } @else if (!store.error()) {
        <app-load-failed (retry)="store.retry()" />
      }
    </app-dialog-frame>
  `,
  styles: [DAY_IN_DIALOG, 'p { margin: 0 0 12px; }'],
})
export class ReopenDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<ReopenDialog, ReopenResult>>(MatDialogRef);
  private readonly removal = new SessionsRemoval();
  protected readonly store = inject(IepStore);
  protected readonly today = schoolToday();

  protected readonly max = NOTE_MAX;
  protected readonly error = signal<string | null>(null);
  /** Why there is no IEP to reopen. */
  protected readonly unread = computed(() => (this.store.iep() ? null : this.store.error()));
  protected readonly form = new FormGroup({
    reason: textControl(NOTE_MAX),
    endDate: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        ({ value }) =>
          value && value < this.today() ? { api: { code: 'iep.reopen.dateInPast' } } : null,
      ],
    }),
  });
  private isDone = false;

  constructor() {
    closesByButtonOnly(this.ref, this.form);
    // It is Active again, or the page behind says why it cannot be.
    effect(() => {
      const iep = this.store.iep();
      if (iep && !iep.canReopen) this.ref.close(this.isDone ? 'reopened' : 'refused');
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected reopen(): void {
    const { reason, endDate } = this.form.controls;
    // The day can have changed since it was typed.
    endDate.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.error.set(null);
    const reopened = { reason: reason.value.trim(), endDate: endDate.value };
    this.removal.save((iep, confirmed) => this.api.reopen(iep, reopened, confirmed), {
      done: () => (this.isDone = true),
      saidKey: 'iep.reopen.done',
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.canReopen,
    });
  }
}
