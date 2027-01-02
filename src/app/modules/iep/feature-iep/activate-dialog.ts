import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatDialogRef } from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  closesByButtonOnly,
  TextLangDirective,
  Sentence,
} from '@shared';
import { IepActivation, IepTermEnd } from '../data-access/activation-models';
import { IepUnfinished } from '../data-access/ending-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepLink } from '../ui/iep-link';
import { IEP_STYLES, IepIsolatedPipe, leadTo } from '../ui/iep-ui';
import { ActivationObstacles, ActivationStanding, hasStudentLeft } from './activation-standing';
import { fillUntouched } from './controls';
import { DAY_IN_DIALOG, DayField } from './day-field';
import { DialogFrame } from './dialog-frame';
import { GuardianPartsChoice, GuardianPartsField } from './guardian-parts-field';
import { ABOUT_TITLE } from './iep-titles';
import { Place, PlaceList } from './place-list';
import { notBefore } from './service-fields';
import { placeOfUnfinished } from './unfinished';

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

/** What is unfinished on the other IEP. Its place is not on this page, so it is only to read. A session has a page of its own. */
const toRead = (unfinished: IepUnfinished[] | undefined): Place[] =>
  (unfinished ?? []).map((u) => ({ ...placeOfUnfinished(u), id: null }));

/**
 * Everything there is to know and to choose before a Draft becomes the Active IEP, and the one button that does it. When another
 * IEP is Active, it is completed at the same moment, which has a confirmation of its own. It closes with the id of the place on
 * the page to go to.
 */
@Component({
  selector: 'app-activate-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ActivationObstacles,
    AppDatePipe,
    DayField,
    DialogFrame,
    GuardianPartsField,
    IepIsolatedPipe,
    IepLink,
    LoadFailed,
    LocalNamePipe,
    MatCheckbox,
    MatRadioButton,
    MatRadioGroup,
    PlaceList,
    RouterLink,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let s = standing.value();
    <app-dialog-frame
      titleKey="iep.activation.dialogTitle"
      sendKey="iep.activation.activate"
      [error]="error()"
      [blockedKey]="blockedKey()"
      [waits]="!ready() && !standing.failed()"
      [notNow]="standing.failed() && 'common.loadFailed'"
      (sent)="activate()"
    >
      <div [formGroup]="form">
        <p>{{ 'iep.activation.whatItDoes' | transloco }}</p>
        @if (s) {
          @if (s.missing.length) {
            <section class="obstacles">
              <h3>{{ 'iep.activation.obstacles' | transloco }}</h3>
              <app-activation-obstacles [standing]="s" (lead)="ref.close($event)" />
            </section>
          }
          @if (s.ends; as ends) {
            <section class="ends">
              <h3>{{ 'iep.activation.ends.title' | transloco }}</h3>
              <p>
                <app-iep-link [iep]="ends" />
              </p>
              <p>{{ 'iep.activation.ends.whatItDoes' | transloco }}</p>
              <p>{{ 'iep.ending.plannedNotHeld' | transloco }}</p>
              @if (rejected().length) {
                <p class="label">{{ 'iep.activation.ends.rejected' | transloco }}</p>
                <app-place-list [places]="rejected()" />
              }
              @if (unfinished().length) {
                <p class="label">{{ 'iep.activation.ends.unfinished' | transloco }}</p>
                <app-place-list [places]="unfinished()" />
              }
              <mat-checkbox formControlName="endsCurrent">{{
                'iep.activation.ends.confirm' | transloco
              }}</mat-checkbox>
            </section>
          }
          @if (s.warnings.length) {
            <section class="warnings">
              <h3>{{ 'iep.activation.warnings.title' | transloco }}</h3>
              <ul>
                @for (w of s.warnings; track $index) {
                  <li>
                    <app-sentence
                      [key]="'iep.activation.warnings.' + w.kind"
                      [params]="{
                        name: w.specialization ? (w.specialization | localName | iepIsolated) : '',
                        outcome: w.diagnosis
                          ? ('diagnosis.approval.outcomes.' + w.diagnosis.outcome | transloco)
                          : '',
                      }"
                    />&ngsp;
                    @if (w.diagnosis; as d) {
                      <a [routerLink]="['/diagnosis/educational-diagnoses', d.id]">{{
                        'iep.activation.warnings.openDiagnosis' | transloco
                      }}</a>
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
                      ·
                      <app-sentence
                        key="iep.activation.endOf"
                        [params]="{ term: (term | localName | iepIsolated) }"
                      />&ngsp;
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
              <app-day-field
                [label]="'iep.activation.lastDay' | transloco"
                inputId="iep-end-date"
                [control]="form.controls.otherDay"
                [min]="s.startDate"
              />
            }
          </section>
          <section>
            <h3>{{ 'iep.guardianView.title' | transloco }}</h3>
            <app-guardian-parts-field [choice]="guardianSees" [fromSettings]="s.guardianSees" />
          </section>
        } @else if (standing.failed()) {
          <app-load-failed (retry)="standing.retry()" />
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      </div>
    </app-dialog-frame>
  `,
  styles: [
    IEP_STYLES,
    DAY_IN_DIALOG,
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
        padding-inline-start: 24px;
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
      app-place-list {
        display: block;
        margin-block: 4px 12px;
      }
      .error {
        font-size: 12px;
        font-weight: 500;
        color: var(--color-danger);
      }
    `,
  ],
})
export class ActivateDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly ref = inject<MatDialogRef<ActivateDialog, string>>(MatDialogRef);
  protected readonly store = inject(IepStore);
  protected readonly standing = inject(ActivationStanding);
  private readonly dates = viewChild<ElementRef<HTMLElement>>('dates');

  protected readonly other = OTHER;
  protected readonly guardianSees = new GuardianPartsChoice();
  protected readonly form = new FormGroup({
    /** A day that can be chosen, or `OTHER`. */
    end: new FormControl<string | null>(null),
    otherDay: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBefore(() => this.standing.value()?.startDate)],
    }),
    guardianSees: this.guardianSees.control,
    /** Confirms that the Active IEP is completed, as it was shown. */
    endsCurrent: new FormControl(false, { nonNullable: true }),
  });
  private readonly confirmsEnd = toSignal(this.form.controls.endsCurrent.valueChanges, {
    initialValue: false,
  });
  /** What the confirmation is about. When it is another IEP, or something else on it, it is asked for again. */
  private shownEnds = '';
  protected readonly rejected = computed(() => toRead(this.standing.value()?.ends?.rejected));
  protected readonly unfinished = computed(() => toRead(this.standing.value()?.ends?.unfinished));
  /** A refusal can name another Active IEP before there is more to say about it. */
  protected readonly ready = computed(() => {
    const standing = this.standing.value();
    return !!standing && standing.activeIepId === (standing.ends?.id ?? null);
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
    if (standing && hasStudentLeft(standing)) return 'iep.activation.blocked.studentLeft';
    if (standing?.missing.length) return 'iep.activation.blocked.missing';
    return standing?.ends && !this.confirmsEnd() ? 'iep.activation.blocked.confirmEnd' : null;
  });
  private readonly mayActivate = computed(() => !!this.store.iep()?.canActivate);

  constructor() {
    const { end, otherDay } = this.form.controls;
    otherDay.disable();
    end.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => (value === OTHER ? otherDay.enable() : otherDay.disable()));
    closesByButtonOnly(this.form);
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
    if (!this.ready() || this.blockedKey()) return;
    const ends = this.standing.value()?.ends;
    const { end, otherDay, guardianSees, endsCurrent } = this.form.controls;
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
      ...(ends && { endsIepId: ends.id }),
    };
    this.store.save((iep) => this.api.activate(iep, confirmed), {
      saidKey: 'iep.activation.done',
      refused: (key, error) => {
        const isAnother = error.code === 'iep.activation.another_active';
        if (isAnother) endsCurrent.reset();
        this.standing.refusedWith(error);
        this.error.set(isAnother ? 'iep.activation.ends.confirmAgain' : key);
      },
      stillShown: (iep) => iep.canActivate,
    });
  }

  /** What was chosen stays, and the rest is the newest. */
  private show(standing: IepActivation): void {
    const ends = JSON.stringify(standing.ends);
    if (ends !== this.shownEnds) this.form.controls.endsCurrent.reset();
    this.shownEnds = ends;
    fillUntouched(
      this.form,
      {
        endsCurrent: this.form.controls.endsCurrent.value,
        end: standing.endDate ?? (standing.termEnds.length ? null : OTHER),
        otherDay: '',
        guardianSees: this.guardianSees.control.value,
      },
      [['end', 'otherDay']],
    );
    this.guardianSees.follow(standing.guardianSees);
  }
}
