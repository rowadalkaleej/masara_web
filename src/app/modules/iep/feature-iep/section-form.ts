import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AbstractControl, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, todayIn } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';

/** A form in a card of the page, with why it was refused and its two buttons. The fields go in it. */
@Component({
  selector: 'app-form-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton],
  template: `
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form (submit)="$event.preventDefault(); sent.emit()" novalidate>
      <div class="form-grid"><ng-content /></div>
      <div class="form-actions">
        <button matButton type="button" [disabled]="store.busy()" (click)="closed.emit()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="store.busy()">
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class FormFrame {
  protected readonly store = inject(IepStore);
  readonly error = input.required<string | null>();
  readonly sent = output<void>();
  readonly closed = output<void>();
}

/** Today where the school is, which can be a day away from the computer. Call it in an injection context. */
const today = () => todayIn(inject(EffectiveSettingsService).timeZone());

/** The day that something took place: today at the latest. It is empty at first, or today. Create it in an injection context. */
export function heldOnControl(inFutureKey: string, startsToday = false) {
  const last = today();
  return new FormControl(startsToday ? last : '', {
    nonNullable: true,
    validators: [
      Validators.required,
      ({ value }) => (value > last ? { api: { code: inFutureKey } } : null),
    ],
  });
}

/** The field of a `heldOnControl`. */
@Component({
  selector: 'app-held-on-field',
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
          [max]="last"
          [formControl]="control()"
        />
      </mat-form-field>
    </app-form-field>
  `,
  styles: 'mat-form-field { inline-size: 100%; }',
})
export class HeldOnField {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly control = input.required<FormControl<string>>();
  protected readonly last = today();
}

/** A text that a person writes in one language. It takes the whole width of the form. */
@Component({
  selector: 'app-written-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <app-form-field
      [label]="label()"
      [for]="inputId()"
      [required]="required()"
      [hint]="'iep.actions.reasonHint' | transloco: { max: max() }"
      [control]="control()"
    >
      <mat-form-field>
        <textarea
          matInput
          dir="auto"
          [rows]="rows()"
          [id]="inputId()"
          [attr.aria-required]="required() || null"
          [formControl]="control()"
        ></textarea>
      </mat-form-field>
    </app-form-field>
  `,
  styles: `
    :host {
      display: block;
      grid-column: 1 / -1;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class WrittenField {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly control = input.required<FormControl<string>>();
  readonly max = input.required<number>();
  readonly required = input(false);
  readonly rows = input(2);
}

/** What the forms of the optional sections, of the team meeting, of the reviews and of the guardian's parts do alike: a new entry, or one that is changed where it stands. */
@Directive()
export abstract class SectionForm implements HasUnsavedChanges {
  protected readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  /** Saved, or left without saving. */
  readonly closed = output<void>();

  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal(false);

  protected abstract readonly form: AbstractControl;
  protected abstract isNew(): boolean;
  protected abstract send(iep: Iep): Observable<Iep>;
  /** Whether what is changed still stands on the IEP that was read again after a refusal. */
  protected abstract isThere(iep: Iep): boolean;

  /** Whether the caller may still send it. */
  protected mayStill(iep: Iep): boolean {
    return iep.canEdit;
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected save(): void {
    this.sent.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('validation.failed');
      return;
    }
    if (!this.isNew() && !this.form.dirty) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    this.store.save((iep) => this.send(iep), {
      done: () => this.closed.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => this.mayStill(iep) && this.isThere(iep),
    });
  }
}
