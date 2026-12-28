import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalPhonePipe } from '@shared';
import { startWith, switchMap } from 'rxjs';

/** Nothing is chosen at first: whoever decides has to say it each time. */
export const tellControl = () => new FormControl<boolean | null>(null, Validators.required);

/** Whether the system tells the person who asked. When it does not, the form says that the school has to. */
@Component({
  selector: 'app-tell-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LocalPhonePipe,
    MatRadioGroup,
    MatRadioButton,
  ],
  template: `
    <app-form-field
      [label]="'students.erasure.tell.label' | transloco"
      for="erasure-tell"
      [required]="true"
      [control]="control()"
    >
      @if (contact(); as c) {
        <p>
          {{ 'students.erasure.tell.contact' | transloco }}
          <bdi dir="ltr">{{ c | localPhone }}</bdi>
        </p>
      } @else {
        <p>{{ 'students.erasure.tell.noContact' | transloco }}</p>
      }
      <mat-radio-group
        id="erasure-tell"
        aria-labelledby="erasure-tell-label"
        [formControl]="control()"
      >
        <mat-radio-button [value]="true" [disabled]="!contact()">{{
          'students.erasure.tell.yes' | transloco
        }}</mat-radio-button>
        <mat-radio-button [value]="false">{{
          'students.erasure.tell.no' | transloco
        }}</mat-radio-button>
      </mat-radio-group>
    </app-form-field>
    <div role="status">
      @if (tell() === false) {
        <p class="alert alert-warning">{{ 'students.erasure.tell.' + rule() | transloco }}</p>
      }
    </div>
  `,
  styles: `
    p {
      margin: 0;
    }
    .alert {
      margin-block-start: 8px;
    }
    mat-radio-group {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class TellChoice {
  readonly control = input.required<FormControl<boolean | null>>();
  readonly contact = input.required<string | null>();
  readonly rule = input<'ruleDecision' | 'ruleExtension'>('ruleDecision');

  protected readonly tell = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c.valueChanges.pipe(startWith(c.value)))),
  );
}
