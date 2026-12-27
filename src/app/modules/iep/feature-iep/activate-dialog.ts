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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, HasUnsavedChanges, LoadFailed, LocalNamePipe } from '@shared';
import { IepActivation, IepTermEnd } from '../data-access/activation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { GuardianPart } from '../data-access/models';
import { IEP_STYLES, leadTo } from '../ui/iep-ui';
import { ActivationObstacles, ActivationStanding } from './activation-standing';
import { fillUntouched } from './controls';
import { GuardianPartsField } from './guardian-parts-field';
import { ABOUT_TITLE } from './iep-titles';
import { notBefore } from './service-fields';

/** A day that nobody proposes. */
const OTHER = 'other';

/** An end date to choose from: what the settings give, the end of a term, or both at once. */
interface EndChoice {
  date: string;
  isProposed: boolean;
  term: IepTermEnd | null;
}

function endChoices({ endDate, termEnds }: IepActivation): EndChoice[] {
  const proposed = endDate && {
    date: endDate,
    isProposed: true,
    term: termEnds.find((t) => t.endDate === endDate) ?? null,
  };
  return [
    ...(proposed ? [proposed] : []),
    ...termEnds
      .filter((t) => t.endDate !== endDate)
      .map((term) => ({ date: term.endDate, isProposed: false, term })),
  ];
}

/**
 * Everything there is to know and to choose before a Draft becomes the Active IEP, and the one button that does it. It closes
 * with the id of the place on the page to go to.
 */
@Component({
  selector: 'app-activate-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ActivationObstacles,
    AppDatePipe,
    FormField,
    GuardianPartsField,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatRadioButton,
    MatRadioGroup,
  ],
  template: `
    @let s = standing.value();
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ 'iep.activation.dialogTitle' | transloco }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="activate()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div #alert class="alert alert-danger" role="alert" tabindex="-1">
            {{ e | transloco }}
          </div>
        }
        <p>{{ 'iep.activation.whatItDoes' | transloco }}</p>
        @if (s) {
          @if (blockedKey()) {
            <section class="obstacles">
              <h3>{{ 'iep.activation.obstacles' | transloco }}</h3>
              <app-activation-obstacles [standing]="s" (lead)="ref.close($event)" />
            </section>
          }
          @if (s.warnings.length) {
            <section class="warnings">
              <h3>{{ 'iep.activation.warnings.title' | transloco }}</h3>
              <ul>
                @for (w of s.warnings; track $index) {
                  <li>
                    {{ 'iep.activation.warnings.' + w.kind | transloco }}
                    @if (w.specialization; as specialization) {
                      <bdi>{{ specialization | localName }}</bdi>
                    }
                  </li>
                }
              </ul>
            </section>
          }
          <section>
            <h3 #dates tabindex="-1">{{ 'iep.activation.dates' | transloco }}</h3>
            <dl class="fields">
              <dt>{{ 'iep.startDate' | transloco }}</dt>
              <dd>
                <bdi>{{ s.startDate | appDate }}</bdi> · {{ 'iep.activation.today' | transloco }}
              </dd>
            </dl>
            @if (!s.endDate) {
              <p>{{ 'iep.activation.noEnd' | transloco }}</p>
            }
            @if (ends().length) {
              <p id="end-date-label" class="label">{{ 'iep.endDate' | transloco }}</p>
              <mat-radio-group
                formControlName="end"
                name="end-date"
                aria-labelledby="end-date-label"
              >
                @for (end of ends(); track end.date) {
                  <mat-radio-button [value]="end.date">
                    <bdi>{{ end.date | appDate }}</bdi>
                    @if (end.term; as term) {
                      · {{ 'iep.activation.endOf' | transloco }} {{ term | localName }}
                    }
                    @if (end.isProposed) {
                      · {{ 'iep.activation.proposed' | transloco }}
                    }
                  </mat-radio-button>
                }
                <mat-radio-button [value]="other">{{
                  'iep.activation.otherDay' | transloco
                }}</mat-radio-button>
              </mat-radio-group>
              @if (needsEnd()) {
                <p class="error" role="alert">{{ 'validation.required' | transloco }}</p>
              }
            }
            @if (isOther()) {
              <app-form-field
                [label]="'iep.activation.lastDay' | transloco"
                for="iep-end-date"
                [required]="true"
                [control]="form.controls.otherDay"
              >
                <mat-form-field>
                  <input
                    matInput
                    type="date"
                    id="iep-end-date"
                    aria-required="true"
                    [min]="s.startDate"
                    formControlName="otherDay"
                  />
                </mat-form-field>
              </app-form-field>
            }
          </section>
          <section>
            <h3>{{ 'iep.guardianView.title' | transloco }}</h3>
            <app-guardian-parts-field
              [control]="form.controls.guardianSees"
              [fromSettings]="s.guardianSees"
            />
          </section>
        } @else if (standing.failed()) {
          <app-load-failed (retry)="standing.retry()" />
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        @if (blockedKey(); as why) {
          <span id="activation-blocked">{{ why | transloco }}</span>
        }
        <button matButton type="button" mat-dialog-close [disabled]="store.busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button
          matButton="filled"
          type="submit"
          [disabled]="!s || !!blockedKey() || store.busy()"
          [attr.aria-describedby]="blockedKey() ? 'activation-blocked' : null"
        >
          {{ 'iep.activation.activate' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      section {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
      .warnings ul {
        display: grid;
        gap: 4px;
        margin: 0;
        padding-inline-start: 20px;
      }
      .fields {
        margin-block-end: 12px;
      }
      .label {
        margin: 0;
        font-weight: 500;
        color: var(--color-text-secondary);
      }
      mat-radio-group {
        display: grid;
        justify-items: start;
      }
      app-form-field {
        display: block;
        max-inline-size: 16rem;
        margin-block-start: 8px;
      }
      mat-form-field {
        inline-size: 100%;
      }
      .error {
        font-size: 12px;
        font-weight: 500;
        color: var(--color-danger);
      }
      mat-dialog-actions {
        flex-wrap: wrap;
        gap: 8px;
      }
      #activation-blocked {
        flex: 1 1 14rem;
      }
    `,
  ],
})
export class ActivateDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly injector = inject(Injector);
  protected readonly ref = inject<MatDialogRef<ActivateDialog, string>>(MatDialogRef);
  protected readonly store = inject(IepStore);
  protected readonly standing = inject(ActivationStanding);
  private readonly alert = viewChild<ElementRef<HTMLElement>>('alert');
  private readonly dates = viewChild<ElementRef<HTMLElement>>('dates');

  protected readonly other = OTHER;
  protected readonly form = new FormGroup({
    /** A day that can be chosen, or `OTHER`. */
    end: new FormControl<string | null>(null),
    otherDay: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBefore(() => this.standing.value()?.startDate)],
    }),
    guardianSees: new FormControl<GuardianPart[]>([], { nonNullable: true }),
  });
  protected readonly error = signal<string | null>(null);
  private readonly sent = signal(false);
  private readonly end = toSignal(this.form.controls.end.valueChanges, { initialValue: null });
  protected readonly isOther = computed(() => this.end() === OTHER);
  protected readonly ends = computed(() => {
    const standing = this.standing.value();
    return standing ? endChoices(standing) : [];
  });
  /** One that was chosen can be gone once the IEP was read again. */
  private readonly hasEnd = computed(
    () => this.isOther() || this.ends().some(({ date }) => date === this.end()),
  );
  protected readonly needsEnd = computed(() => this.sent() && !this.hasEnd());
  /** Why the button cannot be used. */
  protected readonly blockedKey = computed(() => {
    const standing = this.standing.value();
    if (standing?.activeIepId) return 'iep.activation.blocked.anotherActive';
    return standing?.missing.length ? 'iep.activation.blocked.missing' : null;
  });
  private readonly mayActivate = computed(() => !!this.store.iep()?.canActivate);

  constructor() {
    const { end, otherDay } = this.form.controls;
    otherDay.disable();
    end.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => (value === OTHER ? otherDay.enable() : otherDay.disable()));
    // Once something was chosen, only Cancel closes it: a click beside it or the Escape key would lose it.
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => (this.ref.disableClose = this.form.dirty));
    effect(() => {
      const standing = this.standing.value();
      if (standing) untracked(() => this.show(standing));
    });
    // It is Active now, or the page behind says why it can no longer be activated.
    effect(() => {
      if (!this.mayActivate()) this.ref.close(ABOUT_TITLE);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected activate(): void {
    if (!this.standing.value() || this.blockedKey()) return;
    const { end, otherDay, guardianSees } = this.form.controls;
    // The day before which it cannot end can have changed since.
    if (this.isOther()) otherDay.updateValueAndValidity();
    this.sent.set(true);
    this.form.markAllAsTouched();
    if (!this.hasEnd() || (this.isOther() && otherDay.invalid)) {
      leadTo(this.dates()?.nativeElement);
      return;
    }
    this.error.set(null);
    const confirmed = {
      endDate: this.isOther() ? otherDay.value : end.value!,
      guardianSees: guardianSees.value,
    };
    this.store.save((iep) => this.api.activate(iep, confirmed), {
      saidKey: 'iep.activation.done',
      refused: (key, error) => {
        this.standing.refusedWith(error);
        this.error.set(key);
        // The button is at the bottom, and what there is to read at the top.
        afterNextRender(() => leadTo(this.alert()?.nativeElement), { injector: this.injector });
      },
      stillShown: (iep) => iep.canActivate,
    });
  }

  /** What was chosen stays, and the rest is the newest. */
  private show(standing: IepActivation): void {
    fillUntouched(
      this.form,
      {
        end: standing.endDate ?? (standing.termEnds.length ? null : OTHER),
        otherDay: '',
        guardianSees: standing.guardianSees,
      },
      [['end', 'otherDay'], ['guardianSees']],
    );
  }
}
