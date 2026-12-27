import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FormControl, ReactiveFormsModule, ValidatorFn } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, ListSelect, Loaded } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepEntry } from '../data-access/models';
import { OfferedMode, OfferedService, ServiceDays } from '../data-access/service-models';

/** Days are texts like 2026-03-01, which sort as they follow each other. */
export const notBefore =
  (start: () => string | null | undefined): ValidatorFn =>
  ({ value }) =>
    value && value < (start() ?? '') ? { api: { code: 'iep.services.endsBeforeStart' } } : null;

/** The first and the last day of a service. An empty one is that of the IEP. */
export function dayControls() {
  const startDate = new FormControl('', { nonNullable: true });
  const endDate = new FormControl('', {
    nonNullable: true,
    validators: notBefore(() => startDate.value),
  });
  return { startDate, endDate };
}

export const daysOf = (typed: { startDate: string; endDate: string }): ServiceDays => ({
  startDate: typed.startDate || null,
  endDate: typed.endDate || null,
});

/** The two days of a service of either kind. */
@Component({
  selector: 'app-service-days-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    @for (day of days; track day) {
      <app-form-field
        [label]="'iep.services.' + day | transloco"
        [for]="day + '-' + idSuffix()"
        [hint]="'iep.services.' + day + 'Hint' | transloco"
        [control]="controls()[day]"
      >
        <mat-form-field>
          <input
            matInput
            type="date"
            [id]="day + '-' + idSuffix()"
            [formControl]="controls()[day]"
            (input)="controls().endDate.updateValueAndValidity()"
          />
        </mat-form-field>
      </app-form-field>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ServiceDaysFields {
  readonly controls = input.required<ReturnType<typeof dayControls>>();
  readonly idSuffix = input.required<string>();
  protected readonly days = ['startDate', 'endDate'] as const;
}

/** An entry that a service on the IEP can become. */
export type EntryChoice = IepEntry & { mode: OfferedMode };

/** Which service of the catalog it is, on a Draft: this is how a wrong one is corrected. The API refuses it later. */
@Component({
  selector: 'app-service-entry-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, ListSelect],
  template: `
    <app-form-field
      [label]="'iep.services.service' | transloco"
      [for]="'service-' + idSuffix()"
      [required]="true"
      [hint]="'iep.services.serviceHint' | transloco"
      [control]="control()"
    >
      <app-list-select
        [inputId]="'service-' + idSuffix()"
        [formControl]="control()"
        [list]="entries"
        (chosen)="chosen.emit($event)"
      />
    </app-form-field>
  `,
})
export class ServiceEntryField {
  private readonly api = inject(IepApi);
  private readonly store = inject(IepStore);

  readonly control = input.required<FormControl<string>>();
  /** What it is now. It can be chosen also when the catalog no longer offers it. */
  readonly current = input.required<EntryChoice>();
  readonly idSuffix = input.required<string>();
  readonly chosen = output<EntryChoice>();

  private readonly iepId = computed(() => this.store.iep()?.id);
  private readonly offer = Loaded.following(() => {
    this.store.outdated();
    const id = this.iepId();
    return id ? this.api.serviceOffer(id) : null;
  });
  protected readonly entries = this.offer.map(({ services, otherAges }): EntryChoice[] => [
    this.current(),
    ...[...services, ...otherAges].filter((s: OfferedService) => s.id !== this.current().id),
  ]);
}
