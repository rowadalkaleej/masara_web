import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Signal,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { NOT_HELD_REASONS, NotHeldReason } from '../data-access/session-models';
import { textControl } from '../feature-iep/controls';
import { WrittenField } from '../feature-iep/section-form';

/** What the form sends its reason with: the page of the session, or the sheet of a list. */
export abstract class NotHeldStep {
  /** The step that is on its way. */
  abstract readonly step: Signal<string | null>;
  /** @returns Whether it is Not held now. */
  abstract markNotHeld(reason: NotHeldReason, text: string | null): Promise<boolean>;
}

/** Says why a Planned session did not take place. Choosing a reason sends nothing, so a wrong tap does no harm. */
@Component({
  selector: 'app-not-held-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatRadioButton,
    MatRadioGroup,
    ReactiveFormsModule,
    TranslocoPipe,
    WrittenField,
    WaitsDirective,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="send()" novalidate>
      <h3 id="not-held-reason">{{ 'iep.record.notHeld.why' | transloco }}</h3>
      <mat-radio-group
        formControlName="reason"
        name="not-held-reason"
        aria-labelledby="not-held-reason"
        aria-required="true"
      >
        @for (reason of reasons; track reason) {
          <mat-radio-button [value]="reason">{{
            'iep.sessions.notHeld.' + reason | transloco
          }}</mat-radio-button>
        }
      </mat-radio-group>
      @if (sent() && !reason()) {
        <p class="error" role="alert">{{ 'iep.record.notHeld.chooseReason' | transloco }}</p>
      }
      @if (reason() === 'Other') {
        <app-written-field
          [label]="'iep.record.notHeld.text' | transloco"
          inputId="not-held-text"
          [control]="form.controls.text"
          [max]="max"
          [required]="true"
        />
      }
      <p class="muted">{{ 'iep.record.notHeld.hint' | transloco }}</p>
      <div class="actions">
        <button
          matButton="outlined"
          type="button"
          [appWaits]="!!store.step()"
          (click)="closed.emit()"
        >
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="!!store.step()">
          {{ 'iep.record.notHeld.send' | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    mat-radio-group {
      display: grid;
      justify-items: start;
    }
    p {
      margin: 8px 0;
    }
    .error {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-start: 12px;
    }
  `,
})
export class NotHeldForm implements HasUnsavedChanges {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly store = inject(NotHeldStep);

  /** Left without sending it. */
  readonly closed = output<void>();
  /** The session is Not held now. */
  readonly marked = output<void>();

  protected readonly reasons = NOT_HELD_REASONS;
  protected readonly max = NOTE_MAX;
  protected readonly form = new FormGroup({
    reason: new FormControl<NotHeldReason | null>(null),
    text: textControl(NOTE_MAX),
  });
  protected readonly reason = toSignal(this.form.controls.reason.valueChanges, {
    initialValue: null,
  });
  protected readonly sent = signal(false);

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected async send(): Promise<void> {
    this.sent.set(true);
    const { reason, text } = this.form.controls;
    if (!reason.value) {
      this.host.nativeElement.querySelector<HTMLElement>('input')?.focus();
      return;
    }
    const isOther = reason.value === 'Other';
    text.markAsTouched();
    if (isOther && text.invalid) {
      this.host.nativeElement.querySelector<HTMLElement>('textarea')?.focus();
      return;
    }
    const isMarked = await this.store.markNotHeld(reason.value, isOther ? text.value.trim() : null);
    if (isMarked) this.marked.emit();
  }
}
