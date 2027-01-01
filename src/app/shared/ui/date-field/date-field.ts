import {
  AfterContentChecked,
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  NgControl,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { DateAdapter, MAT_DATE_FORMATS } from '@angular/material/core';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerIntl,
  MatDatepickerToggle,
  MatDatepickerToggleIcon,
} from '@angular/material/datepicker';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, fromEvent, mergeWith, of, switchMap, take, takeUntil } from 'rxjs';
import { controlErrorKey } from '../../forms/control-error-key';
import { HijriPipe } from '../../pipes/hijri';
import { FormField } from '../form-field/form-field';
import { CalendarHeader } from './calendar-header';
import { SCHOOL_DATE_FORMATS, SchoolDateAdapter, SchoolDatepickerIntl } from './school-calendar';
import { EXAMPLE_DAY, readDay, writeDay } from './typed-day';
import { Sentence } from '../sentence/sentence';

const OWN_ERRORS = ['date', 'dateMin', 'dateMax'];

/**
 * A date, typed in the format of the school or picked from a calendar. Its value is a day like `2026-03-01`, or '' for none, as with
 * the browser's own date input, which is not used: that one follows the language of the browser. What cannot be read, and a day
 * outside `min` and `max`, are errors of the control.
 *
 * `<app-form-field for="held-on" …><app-date-field inputId="held-on" formControlName="heldOn" [max]="today()" /></app-form-field>`
 */
@Component({
  selector: 'app-date-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HijriPipe,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatDatepickerToggleIcon,
    MatFormField,
    MatIcon,
    MatInput,
    MatSuffix,
    TranslocoPipe,
    Sentence,
  ],
  providers: [
    { provide: DateAdapter, useExisting: SchoolDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: SCHOOL_DATE_FORMATS },
    { provide: MatDatepickerIntl, useExisting: SchoolDatepickerIntl },
    { provide: NG_VALUE_ACCESSOR, multi: true, useExisting: forwardRef(() => DateField) },
    { provide: NG_VALIDATORS, multi: true, useExisting: forwardRef(() => DateField) },
  ],
  template: `
    <mat-form-field>
      <input
        #text
        matInput
        dir="ltr"
        autocomplete="off"
        [matDatepicker]="calendar"
        [id]="inputId()"
        [value]="written()"
        [min]="min() || null"
        [max]="max() || null"
        [disabled]="disabled()"
        [placeholder]="placeholder() | transloco"
        [attr.aria-label]="label() || null"
        [required]="!!field?.required()"
        [aria-describedby]="describedBy()"
        (input)="type(text.value)"
        (dateChange)="pick($event.value)"
        (focus)="isPressed = false"
        (blur)="leave($event)"
      />
      <mat-datepicker-toggle
        matSuffix
        [for]="calendar"
        (pointerdown)="press($event)"
        (focusout)="leave($event)"
      >
        <mat-icon matDatepickerToggleIcon svgIcon="calendar_month" />
      </mat-datepicker-toggle>
    </mat-form-field>
    <mat-datepicker #calendar [calendarHeaderComponent]="header" (closed)="touched()" />
    @if (hijriOf(); as day) {
      <div class="hijri" [id]="inputId() + '-hijri'">{{ day | hijri }}</div>
    }
    @if (ownError(); as e) {
      <div class="error" role="alert" [id]="errorId()">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      inline-size: 100%;
    }
    mat-datepicker-toggle {
      --mat-icon-button-state-layer-size: 32px;
      --mat-icon-button-icon-size: 20px;
      --mat-datepicker-toggle-icon-color: var(--color-text-muted);
    }
    .hijri,
    .error {
      margin-block-start: 8px;
      font-size: 12px;
    }
    .hijri {
      color: var(--color-text-muted);
    }
    .error {
      color: var(--color-danger);
      font-weight: 500;
    }
  `,
})
export class DateField
  implements AfterContentChecked, AfterViewInit, ControlValueAccessor, OnDestroy, OnInit, Validator
{
  private readonly injector = inject(Injector);
  private readonly destroyed = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly adapter = inject(SchoolDateAdapter);
  protected readonly field = inject(FormField, { optional: true });

  /** The id of the input, for the label of the `app-form-field` around it. */
  readonly inputId = input('');
  /** The name of the input where no `app-form-field` gives it one. */
  readonly label = input('');
  /** The first and the last day that can be chosen. */
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
  /** The same day in the Hijri calendar below the field, to compare a birth date with papers. */
  readonly showHijri = input(false);

  private readonly text = viewChild.required<ElementRef<HTMLInputElement>>('text');
  private readonly matInput = viewChild.required(MatInput);
  private readonly picker = viewChild.required<MatDatepickerInput<string>>(MatDatepickerInput);
  private drawn = false;
  protected readonly header = CalendarHeader;
  /** The button of the calendar. In Safari the text loses the focus to nothing then, because a button does not take it. */
  protected isPressed = false;

  /** What the form last wrote here. What is typed does not come back through it, or it would be rewritten under the cursor. */
  protected readonly written = signal<string | null>(null);
  protected readonly disabled = signal(false);
  protected readonly placeholder = computed(
    () => `calendar.formats.${this.settings.dateFormat().replace(/\W/g, '_')}`,
  );
  private changed: (day: string) => void = () => undefined;
  protected touched: () => void = () => undefined;

  private ngControl: NgControl | null = null;
  private readonly control = signal<AbstractControl | null>(null);
  private readonly events = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c?.events ?? of(null))),
  );
  private readonly state = computed(() => {
    this.events();
    const c = this.control();
    return {
      day: c?.valid || c?.disabled ? (c.value as string) : '',
      errors: c?.invalid && c.touched ? c.errors : null,
    };
  });
  protected readonly hijriOf = computed(() => (this.showHijri() ? this.state().day : ''));
  /** Where no field around it has the control, nothing else would say it. */
  protected readonly ownError = computed(() =>
    this.field?.control() ? null : controlErrorKey(this.state().errors),
  );
  protected readonly errorId = computed(() => `${this.inputId()}-error`);
  protected readonly describedBy = computed(() =>
    [this.hijriOf() && `${this.inputId()}-hijri`, this.ownError() && this.errorId()]
      .filter(Boolean)
      .join(' '),
  );

  constructor() {
    effect(() => {
      this.min();
      this.max();
      untracked(() => this.checkAgain());
    });
    // The input has no control of its own, so it takes its error from this one's.
    effect(() => {
      const input = this.matInput();
      input.errorState = !!this.state().errors;
      input.stateChanges.next();
    });
  }

  ngOnInit(): void {
    // Not earlier: the control asks for its validators, and this is one of them.
    this.ngControl = this.injector.get(NgControl, null, { self: true, optional: true });
  }

  /** After the directives on this element, which can have got another control. */
  ngAfterContentChecked(): void {
    this.control.set(this.ngControl?.control ?? null);
  }

  ngAfterViewInit(): void {
    this.drawn = true;
    // The calendar has no label of its own field to be named by.
    this.picker().getOverlayLabelId = () => (this.field ? `${this.inputId()}-label` : null);
    // The input has just been written again in another format, and a text that could not be read is gone.
    this.adapter.localeChanges
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe(() => this.checkAgain());
  }

  /** A form can keep the control when it stops asking for the date. Nobody could then correct what is wrong here. */
  ngOnDestroy(): void {
    this.drawn = false;
    queueMicrotask(() => this.checkAgain());
  }

  /** Only where that changes what is said here: a check takes away what the API said about the value. */
  private checkAgain(): void {
    const control = this.control();
    if (!control) return;
    const now = Object.keys(this.drawn ? (this.validate(control) ?? {}) : {});
    if (OWN_ERRORS.some((e) => control.hasError(e) !== now.includes(e))) {
      control.updateValueAndValidity();
    }
  }

  writeValue(value: string | null | undefined): void {
    const day = value?.slice(0, 10) || null;
    this.written.set(day);
    // Also when it is the same as before: something else can have been typed since.
    if (this.drawn) this.picker().value = day;
  }

  registerOnChange(changed: (day: string) => void): void {
    this.changed = changed;
  }

  registerOnTouched(touched: () => void): void {
    this.touched = touched;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  validate({ value: day }: AbstractControl<string | null>): ValidationErrors | null {
    const format = this.settings.dateFormat();
    // Isolated, or the parts of a date with hyphens change places inside an Arabic sentence.
    const say = (d: string) => ({ day: `\u2066${writeDay(d, format)}\u2069` });
    if (!day) {
      const typed = this.drawn && this.text().nativeElement.value.trim();
      return typed ? { date: say(EXAMPLE_DAY) } : null;
    }
    const [min, max] = [this.min(), this.max()];
    if (min && day < min) return { dateMin: say(min) };
    if (max && day > max) return { dateMax: say(max) };
    return null;
  }

  protected type(text: string): void {
    this.changed(readDay(text, this.settings.dateFormat()) ?? '');
  }

  /** Also called when a typed date is left, which the control has already. */
  protected pick(day: string | null): void {
    if (day && day !== this.control()?.value) this.changed(day);
  }

  /** The press is over when it becomes a click, which opens the calendar. Dragged off the button or as a swipe it opens nothing. */
  protected press({ currentTarget: toggle }: Event): void {
    this.isPressed = true;
    fromEvent<PointerEvent>(document, 'pointerup')
      .pipe(
        // A finger stays with the button that it came down on, so the event does not say where it ended.
        filter(
          (e) => !(toggle as Element).contains(document.elementFromPoint(e.clientX, e.clientY)),
        ),
        mergeWith(fromEvent(document, 'pointercancel')),
        take(1),
        takeUntil(fromEvent(document, 'click', { capture: true })),
        takeUntilDestroyed(this.destroyed),
      )
      .subscribe(() => {
        this.isPressed = false;
        if (!this.host.nativeElement.contains(document.activeElement)) this.touched();
      });
  }

  /** Going from the text to its calendar is not leaving the field. */
  protected leave({ relatedTarget }: FocusEvent): void {
    if (this.isPressed && !relatedTarget) return;
    if (relatedTarget instanceof Node && this.host.nativeElement.contains(relatedTarget)) return;
    this.touched();
  }
}
