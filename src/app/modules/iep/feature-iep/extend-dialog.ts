import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IEP_STYLES } from '../ui/iep-ui';
import { DAY_IN_DIALOG, DayField, schoolToday } from './day-field';
import { DialogFrame } from './dialog-frame';
import { closesByButtonOnly } from './iep-dialog';
import { ABOUT_TITLE, END_TITLE } from './iep-titles';
import { SessionsRemoval } from './sessions-removal';

/** Moves the end date of an Active IEP to a later day. It closes with the id of the place on the page to go to. */
@Component({
  selector: 'app-extend-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DayField, DialogFrame],
  template: `
    <app-dialog-frame
      titleKey="iep.ending.extend.title"
      sendKey="iep.ending.extend.send"
      [error]="error()"
      (sent)="extend()"
    >
      <dl class="fields">
        <dt>{{ 'iep.ending.extend.now' | transloco }}</dt>
        <dd>
          <bdi>{{ store.iep()?.endDate | appDate }}</bdi>
        </dd>
      </dl>
      <app-day-field
        [label]="'iep.ending.extend.next' | transloco"
        inputId="new-end-date"
        [control]="endDate"
        [min]="store.iep()?.endDate ?? null"
      />
      <p>{{ 'iep.ending.extend.whatItDoes' | transloco }}</p>
    </app-dialog-frame>
  `,
  styles: [IEP_STYLES, DAY_IN_DIALOG, 'p { margin: 0; }'],
})
export class ExtendDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<ExtendDialog, string>>(MatDialogRef);
  private readonly removal = new SessionsRemoval();
  private readonly today = schoolToday();
  protected readonly store = inject(IepStore);

  protected readonly error = signal<string | null>(null);
  protected readonly endDate = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      ({ value }) =>
        value && (value <= (this.store.iep()?.endDate ?? '') || value < this.today())
          ? { api: { code: 'iep.errors.end_date.not_later' } }
          : null,
    ],
  });

  constructor() {
    closesByButtonOnly(this.ref, this.endDate);
    effect(() => {
      if (!this.store.iep()?.canChangeEndDate) this.ref.close(END_TITLE);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.endDate.dirty;
  }

  protected extend(): void {
    // Somebody can have moved the date since it was typed.
    this.endDate.updateValueAndValidity();
    this.endDate.markAsTouched();
    if (this.endDate.invalid) return;
    this.error.set(null);
    const endDate = this.endDate.value;
    this.removal.save((iep, confirmed) => this.api.changeEndDate(iep, endDate, confirmed), {
      saidKey: 'iep.ending.extend.done',
      done: () => this.ref.close(ABOUT_TITLE),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.canChangeEndDate,
    });
  }
}
