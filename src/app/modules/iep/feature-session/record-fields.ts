import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, NumberText, appDateText, staysOpenWhile } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { RecordEditing } from '../data-access/record-editing';
import { numberControl } from '../feature-iep/controls';
import { DayField, schoolToday } from '../feature-iep/day-field';
import { IEP_STYLES, IepIsolatedPipe, isolated } from '../ui/iep-ui';
import { IepHeldApartPipe } from '../ui/session-text';

/** One day, as in the API. */
const MOST_MINUTES = 1440;

/**
 * What the record says beside the results: when the session was held and how long, and the notes. What is typed goes into the record at
 * once. A value that the record cannot have stays in its field.
 */
@Component({
  selector: 'app-record-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DayField,
    FormField,
    IepHeldApartPipe,
    IepIsolatedPipe,
    MatFormField,
    MatInput,
    NumberText,
  ],
  template: `
    <div class="when">
      <div>
        <app-day-field
          [label]="'iep.record.heldDate' | transloco"
          inputId="held-date"
          [control]="form.controls.heldDate"
          [min]="store.session()?.iep?.startDate ?? null"
          [max]="today()"
        />
        @if (apart(); as days) {
          @if (days | iepHeldApart; as text) {
            <p class="hint">
              {{ text }}
              {{
                'iep.record.plannedWas'
                  | transloco: { day: (days.plannedDate | appDate | iepIsolated) }
              }}
            </p>
          }
        }
      </div>
      <app-form-field
        [label]="'iep.record.actualMinutes' | transloco"
        for="actual-minutes"
        [required]="true"
        [control]="form.controls.actualMinutes"
      >
        <mat-form-field>
          <input
            matInput
            appNumberText
            inputmode="numeric"
            aria-required="true"
            id="actual-minutes"
            [formControl]="form.controls.actualMinutes"
          />
        </mat-form-field>
      </app-form-field>
    </div>
    @for (note of notes; track note) {
      <app-form-field
        [label]="'iep.record.' + note | transloco"
        [for]="note"
        [hint]="'iep.record.' + note + 'Hint' | transloco"
        [control]="form.controls[note]"
      >
        <mat-form-field>
          <textarea
            matInput
            rows="2"
            dir="auto"
            [id]="note"
            [formControl]="form.controls[note]"
          ></textarea>
        </mat-form-field>
      </app-form-field>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      .when {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
        gap: 12px;
        margin-block: 16px;
      }
      mat-form-field {
        inline-size: 100%;
      }
      app-form-field {
        display: block;
        margin-block-end: 12px;
      }
      .hint {
        margin: 4px 0;
        color: var(--color-text-secondary);
      }
    `,
  ],
})
export class RecordFields {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dateText = appDateText();
  protected readonly store = inject(RecordEditing);
  protected readonly today = schoolToday();

  protected readonly notes = ['sessionNote', 'internalNote'] as const;
  protected readonly apart = computed(() => ({
    plannedDate: this.store.session()?.plannedDate ?? null,
    heldDate: this.store.record().heldDate,
  }));

  /** It is invalid while something typed is not in the record. */
  readonly form = new FormGroup({
    heldDate: new FormControl('', {
      nonNullable: true,
      validators: ({ value }) => this.heldDateError(value),
    }),
    actualMinutes: numberControl(1, MOST_MINUTES),
    sessionNote: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(NOTE_MAX),
    }),
    internalNote: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(NOTE_MAX),
    }),
  });

  constructor() {
    // A value that was refused is only in its field, and would be lost with the sheet.
    staysOpenWhile(() => this.form.invalid);
    const { heldDate, actualMinutes, sessionNote, internalNote } = this.form.controls;
    // A value that cannot be saved stays in its field, and holds nothing else up.
    const follow = <T>(control: FormControl<T>, take: (value: T) => void) =>
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
        if (control.valid) take(value);
      });
    follow(heldDate, (day) => this.store.setDetail('heldDate', day || null));
    follow(actualMinutes, (n) => this.store.setDetail('actualMinutes', n));
    follow(sessionNote, (text) => this.store.setDetail('sessionNote', text || null));
    follow(internalNote, (text) => this.store.setDetail('internalNote', text || null));
    // What the page has: at the start, and when the person took what somebody else wrote.
    effect(() => {
      const record = this.store.record();
      const show = <T>(control: FormControl<T>, value: T) => {
        if (control.valid && control.value !== value) control.setValue(value, { emitEvent: false });
      };
      untracked(() => {
        show(heldDate, record.heldDate ?? '');
        show(actualMinutes, record.actualMinutes);
        show(sessionNote, record.sessionNote ?? '');
        show(internalNote, record.internalNote ?? '');
      });
    });
    effect(() => {
      if (this.store.refusedDay()) untracked(() => heldDate.updateValueAndValidity());
    });
  }

  /** Whether all that is typed is in the record. Else the first field that is not has the focus. */
  isFilledIn(): boolean {
    this.form.markAllAsTouched();
    if (this.form.valid) return true;
    this.host.nativeElement
      .querySelector<HTMLElement>(
        ':is(input, textarea).ng-invalid, app-date-field.ng-invalid input',
      )
      ?.focus();
    return false;
  }

  focus(gap: 'HeldDate' | 'ActualMinutes'): void {
    const id = gap === 'HeldDate' ? 'held-date' : 'actual-minutes';
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }

  private heldDateError(day: string) {
    if (!day) return null;
    const start = this.store.session()?.iep.startDate;
    const refused = this.store.refusedDay();
    const code =
      refused?.day === day
        ? refused.key
        : day > this.today()
          ? 'iep.errors.sessions.held_in_future'
          : start && day < start
            ? 'iep.errors.sessions.held_before_start'
            : null;
    if (!code) return null;
    const startDate = isolated(this.dateText(refused?.startDate || (start ?? null)));
    return { api: { code, args: { startDate } } };
  }
}
