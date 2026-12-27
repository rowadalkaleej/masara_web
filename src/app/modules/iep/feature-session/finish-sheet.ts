import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { AuthService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, FormField, HasUnsavedChanges, NumberText, appDateText } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { SessionRecordStore } from '../data-access/session-record.store';
import { hasResult } from '../data-access/session-values';
import { numberControl } from '../feature-iep/controls';
import { DayField, schoolToday } from '../feature-iep/day-field';
import { IEP_STYLES, IepIsolatedPipe, IepTextPipe, isolated, personName } from '../ui/iep-ui';
import { IepResultPipe } from '../ui/result-text';
import { IepHeldApartPipe } from '../ui/session-text';
import { countText } from '../ui/setting-text';

/** One day, as in the API. */
const MOST_MINUTES = 1440;

/** What the sheet leads to: the end, or the board for a result that is missing. */
export type SheetResult = 'done' | 'board';

/**
 * The end of a session in one sheet: what was recorded, when it was held and how long, the notes, what is missing, and the signature. What
 * is typed goes into the record at once and is saved with it, so nothing is lost when the sheet is closed.
 */
@Component({
  selector: 'app-finish-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DayField,
    FormField,
    IepHeldApartPipe,
    IepIsolatedPipe,
    IepResultPipe,
    IepTextPipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    NumberText,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ (isSigned() ? 'iep.record.finish.missingTitle' : 'iep.record.finish.title') | transloco }}
    </h2>
    <mat-dialog-content>
      <div [attr.inert]="store.step() ? '' : null">
        <section>
          <h3>{{ worked() }}</h3>
          <ul class="results">
            @for (o of recorded(); track o.objectiveId) {
              <li>
                <bdi class="name">{{ o.performance | iepText }}</bdi>
                <strong>{{ store.record().results[o.objectiveId] | iepResult: o }}</strong>
              </li>
            }
          </ul>
          @if (store.loose().length) {
            <div class="loose" role="status">
              {{ 'iep.record.loose.inSheet' | transloco }}
              <ul>
                @for (o of store.loose(); track o.objectiveId) {
                  <li>
                    <bdi>{{ o.performance | iepText }}</bdi>
                  </li>
                }
              </ul>
            </div>
          }
        </section>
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
      </div>
      <div class="missing" role="status">
        @if (store.missing().length) {
          <h3 #missingTitle tabindex="-1">{{ 'iep.record.missing' | transloco }}</h3>
          <ul>
            @for (gap of store.missing(); track gap) {
              <li>{{ 'iep.record.gaps.' + gap | transloco }}</li>
            }
          </ul>
          <p>
            {{
              (isSigned() ? 'iep.record.finish.completeLater' : 'iep.record.finish.whatLater')
                | transloco
            }}
          </p>
        } @else {
          <p>{{ 'iep.record.finish.nothingMissing' | transloco }}</p>
        }
      </div>
      @if (!isSigned()) {
        <p class="signature">
          {{ 'iep.record.finish.signature' | transloco: { name: (me() | iepIsolated) } }}
        </p>
      }
      @if (store.stepError(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (asks()) {
        <button matButton="outlined" type="button" [disabled]="isBusy()" (click)="finishLater()">
          {{ 'iep.record.finish.signLater' | transloco }}
        </button>
        <button matButton="filled" type="button" [disabled]="isBusy()" (click)="completeNow()">
          {{ 'iep.record.finish.completeNow' | transloco }}
        </button>
      } @else {
        <button matButton type="button" mat-dialog-close [disabled]="isBusy()">
          {{ 'iep.record.finish.back' | transloco }}
        </button>
        @if (!isSigned()) {
          <button matButton="filled" type="button" [disabled]="isBusy()" (click)="sign()">
            {{ 'iep.record.finish.sign' | transloco }}
          </button>
        } @else if (!store.missing().length) {
          <button matButton="filled" type="button" [disabled]="isBusy()" (click)="complete()">
            {{ 'iep.record.finish.complete' | transloco }}
          </button>
        }
      }
    </mat-dialog-actions>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        --mat-button-filled-container-height: 48px;
        --mat-button-outlined-container-height: 48px;
        --mat-button-text-container-height: 48px;
      }
      ul {
        margin: 0;
        padding-inline-start: 24px;
      }
      p {
        margin: 4px 0;
      }
      .results {
        list-style: none;
        padding: 0;
      }
      .results li {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0 12px;
        padding-block: 8px;
        border-block-end: 1px solid var(--color-border);
      }
      .name {
        flex: 1 1 12rem;
        overflow-wrap: anywhere;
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
        color: var(--color-text-secondary);
      }
      .loose {
        margin-block-start: 12px;
      }
      .missing {
        margin-block: 16px 8px;
        padding-block-start: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      .signature {
        font-weight: 500;
      }
      .alert {
        margin: 8px 0 0;
      }
      mat-dialog-actions {
        flex-wrap: wrap;
        gap: 8px;
      }
    `,
  ],
})
export class FinishSheet implements HasUnsavedChanges {
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<FinishSheet, SheetResult>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly dateText = appDateText();
  protected readonly store = inject(SessionRecordStore);
  protected readonly today = schoolToday();

  private readonly missingTitle = viewChild<ElementRef<HTMLElement>>('missingTitle');
  protected readonly notes = ['sessionNote', 'internalNote'] as const;
  /** "Sign" was pressed while something is missing. */
  private readonly isAsked = signal(false);
  protected readonly asks = computed(
    () => this.isAsked() && !this.isSigned() && this.store.missing().length > 0,
  );
  protected readonly isSigned = computed(() => this.store.session()?.status === 'Incomplete');
  protected readonly isBusy = computed(() => !!this.store.step());
  protected readonly recorded = computed(() =>
    this.store.board().filter((o) => hasResult(this.store.record().results[o.objectiveId])),
  );
  protected readonly worked = computed(() =>
    countText('iep.record.worked', this.recorded().length, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    ),
  );
  protected readonly apart = computed(() => ({
    plannedDate: this.store.session()?.plannedDate ?? null,
    heldDate: this.store.record().heldDate,
  }));
  protected readonly me = computed(() => {
    const user = this.auth.user();
    if (!user) return '';
    return personName({ ...user, fullNameEn: user.fullNameEn ?? null }, this.language.code());
  });

  protected readonly form = new FormGroup({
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
    const { heldDate, actualMinutes, sessionNote, internalNote } = this.form.controls;
    // A value that cannot be saved stays in its field, and holds nothing else up.
    const follow = <T>(control: FormControl<T>, take: (value: T) => void) =>
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
        if (control.valid) take(value);
        this.ref.disableClose = this.form.invalid;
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
    // The page says what became of it.
    effect(() => {
      if (!this.store.session()?.canRecord || this.store.conflict()) this.ref.close('done');
    });
  }

  /** A value that was refused is not in the record. */
  hasUnsavedChanges(): boolean {
    return this.form.invalid;
  }

  protected async sign(): Promise<void> {
    if (!this.isFilledIn()) return;
    if (!this.store.missing().length && (await this.store.sign(false))) {
      this.ref.close('done');
      return;
    }
    // The API can say that something is missing which the page did not expect.
    if (this.store.missing().length) this.ask();
  }

  protected async finishLater(): Promise<void> {
    if (this.isFilledIn() && (await this.store.sign(true))) this.ref.close('done');
  }

  protected async complete(): Promise<void> {
    if (this.isFilledIn() && (await this.store.complete())) this.ref.close('done');
  }

  /** Leads to the first thing that is missing. */
  protected completeNow(): void {
    this.isAsked.set(false);
    const [first] = this.store.missing();
    if (first === 'Result') {
      this.ref.close('board');
      return;
    }
    const id = first === 'HeldDate' ? 'held-date' : 'actual-minutes';
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }

  private ask(): void {
    this.isAsked.set(true);
    afterNextRender(() => this.missingTitle()?.nativeElement.focus(), { injector: this.injector });
  }

  private isFilledIn(): boolean {
    this.form.markAllAsTouched();
    if (this.form.valid) return true;
    this.host.nativeElement.querySelector<HTMLElement>(':is(input, textarea).ng-invalid')?.focus();
    return false;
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
