import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { EffectiveSettingsService } from '@core';
import { FormField, formatAppDate, todayIn } from '@shared';

/** Today where the school is, which can be a day away from the computer. Call it in an injection context. */
export function schoolToday(): () => string {
  const settings = inject(EffectiveSettingsService);
  return () => todayIn(settings.timeZone());
}

/** The day of a moment there, like `2026-03-08`. Call it in an injection context. */
export function schoolDay(): (moment: string) => string {
  const settings = inject(EffectiveSettingsService);
  return (moment) =>
    formatAppDate(moment, 'date', {
      timeZone: settings.timeZone(),
      dateFormat: 'yyyy-MM-dd',
      calendar: 'gregorian',
    });
}

/** A day that has to be chosen, and the first and the last one that make sense. The control refuses the others. */
@Component({
  selector: 'app-day-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormField, MatFormField, MatInput],
  template: `
    <app-form-field [label]="label()" [for]="inputId()" [required]="true" [control]="control()">
      <mat-form-field>
        <input
          matInput
          type="date"
          aria-required="true"
          [id]="inputId()"
          [attr.min]="min()"
          [attr.max]="max()"
          [formControl]="control()"
        />
      </mat-form-field>
    </app-form-field>
  `,
  styles: 'mat-form-field { inline-size: 100%; }',
})
export class DayField {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly control = input.required<FormControl<string>>();
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
}

/** In a dialog the field of a day is not wider than it has to be. */
export const DAY_IN_DIALOG = `
  app-day-field {
    display: block;
    max-inline-size: 16rem;
    margin-block: 12px;
  }
`;
