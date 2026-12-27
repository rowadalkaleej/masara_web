import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, HasUnsavedChanges, todayIn } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IEP_STYLES } from '../ui/iep-ui';
import { DialogFrame } from './dialog-frame';
import { closesByButtonOnly } from './iep-dialog';
import { ABOUT_TITLE, END_TITLE } from './iep-titles';

/** Moves the end date of an Active IEP to a later day. It closes with the id of the place on the page to go to. */
@Component({
  selector: 'app-extend-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DialogFrame,
    FormField,
    MatFormField,
    MatInput,
  ],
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
      <app-form-field
        [label]="'iep.ending.extend.next' | transloco"
        for="new-end-date"
        [required]="true"
        [control]="endDate"
      >
        <mat-form-field>
          <input
            matInput
            type="date"
            id="new-end-date"
            aria-required="true"
            [min]="store.iep()?.endDate"
            [formControl]="endDate"
          />
        </mat-form-field>
      </app-form-field>
      <p>{{ 'iep.ending.extend.whatItDoes' | transloco }}</p>
    </app-dialog-frame>
  `,
  styles: [
    IEP_STYLES,
    `
      app-form-field {
        display: block;
        max-inline-size: 16rem;
        margin-block: 12px;
      }
      mat-form-field {
        inline-size: 100%;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class ExtendDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly ref = inject<MatDialogRef<ExtendDialog, string>>(MatDialogRef);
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
    this.store.save((iep) => this.api.changeEndDate(iep, this.endDate.value), {
      saidKey: 'iep.ending.extend.done',
      done: () => this.ref.close(ABOUT_TITLE),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.canChangeEndDate,
    });
  }

  /** Where the school is, which can be a day away from the computer. */
  private today(): string {
    return todayIn(this.settings.timeZone());
  }
}
