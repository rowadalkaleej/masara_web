import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  HasUnsavedChanges,
  SectionTitle,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import {
  IepPlacement,
  MAX_PERIODS_PER_WEEK,
  PLACEMENT_KINDS,
  PlacementKind,
  SHARED_ACTIVITIES_MAX,
} from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IEP_STYLES } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { fillUntouched, numberControl } from './controls';
import { FormInPlace } from './form-in-place';
import { PLACEMENT_TITLE } from './iep-titles';

/** Where the student mainly learns: one choice for the whole IEP. Whoever may edit the IEP chooses it. */
@Component({
  selector: 'app-placement-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    IepNonePipe,
    MatButton,
    MatFormField,
    MatInput,
    MatRadioButton,
    MatRadioGroup,
    SectionTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let p = placement();
    @let c = form.controls;
    <section class="card">
      <div class="title">
        <h2
          #heading
          [id]="titleId"
          class="card-title"
          tabindex="-1"
          [appSectionTitle]="'iep.placement.title' | transloco"
        >
          {{ 'iep.placement.title' | transloco }}
        </h2>
        @if (canEdit() && !edits()) {
          <button matButton="outlined" type="button" (click)="edit()">
            {{ (p ? 'iep.edit' : 'iep.placement.choose') | transloco }}
            @if (p) {
              <span class="cdk-visually-hidden">{{ 'iep.placement.title' | transloco }}</span>
            }
          </button>
        }
      </div>
      @if (edits()) {
        <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <p class="muted">{{ 'iep.placement.hint' | transloco }}</p>
          <mat-radio-group formControlName="kind" name="placement" [aria-labelledby]="titleId">
            @for (kind of kinds; track kind) {
              <mat-radio-button [value]="kind">{{
                'iep.placement.kinds.' + kind | transloco
              }}</mat-radio-button>
            }
          </mat-radio-group>
          @if (needsKind()) {
            <p class="error" role="alert">{{ 'validation.required' | transloco }}</p>
          }
          @if (isPartial()) {
            <div class="partial">
              <app-form-field
                [label]="'iep.placement.periodsPerWeek' | transloco"
                for="periods-per-week"
                [hint]="'iep.placement.optional' | transloco"
                [control]="c.periodsPerWeek"
              >
                <mat-form-field class="number">
                  <input
                    matInput
                    type="number"
                    dir="ltr"
                    id="periods-per-week"
                    formControlName="periodsPerWeek"
                  />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'iep.placement.sharedActivities' | transloco"
                for="shared-activities"
                [hint]="'iep.placement.sharedActivitiesHint' | transloco: { max }"
                [control]="c.sharedActivities"
              >
                <mat-form-field>
                  <textarea
                    matInput
                    rows="3"
                    dir="auto"
                    id="shared-activities"
                    formControlName="sharedActivities"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
            </div>
          }
          <div class="form-actions">
            <button matButton type="button" [appWaits]="store.busy()" (click)="close()">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [appWaits]="store.busy()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      } @else if (p) {
        <p class="kind">{{ 'iep.placement.kinds.' + p.kind | transloco }}</p>
        @if (p.kind === 'PartialInclusion') {
          <dl class="fields">
            <dt>{{ 'iep.placement.periodsPerWeek' | transloco }}</dt>
            <dd>
              <bdi>{{ p.periodsPerWeek ?? '—' }}</bdi>
            </dd>
            <dt>{{ 'iep.placement.sharedActivities' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ p.sharedActivities ?? '—' }}</bdi>
            </dd>
          </dl>
        }
      } @else {
        <p class="muted">{{ 'iep.placement.none' | iepNone | transloco }}</p>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      .kind {
        font-weight: 500;
      }
      .fields,
      .partial {
        margin-block-start: 12px;
      }
      mat-radio-group {
        display: grid;
        justify-items: start;
        margin-block-start: 8px;
      }
      .partial {
        display: grid;
        gap: 16px;
      }
      mat-form-field {
        inline-size: 100%;
      }
      .number {
        max-inline-size: 12rem;
      }
      .error {
        font-size: 12px;
        font-weight: 500;
        color: var(--color-danger);
      }
    `,
  ],
})
export class PlacementCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly placement = input.required<IepPlacement | null>();
  readonly canEdit = input.required<boolean>();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly titleId = PLACEMENT_TITLE;
  protected readonly kinds = PLACEMENT_KINDS;
  protected readonly max = SHARED_ACTIVITIES_MAX;
  protected readonly form = new FormGroup({
    kind: new FormControl<PlacementKind | null>(null, Validators.required),
    periodsPerWeek: numberControl(1, MAX_PERIODS_PER_WEEK),
    sharedActivities: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(SHARED_ACTIVITIES_MAX),
    }),
  });
  private readonly kind = toSignal(this.form.controls.kind.valueChanges, { initialValue: null });
  protected readonly isPartial = computed(() => this.kind() === 'PartialInclusion');
  private readonly sent = signal(false);
  protected readonly needsKind = computed(() => this.sent() && !this.kind());

  protected readonly error = signal<string | null>(null);
  private readonly place = new FormInPlace<'edit'>(() => this.heading().nativeElement.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());

  constructor() {
    effect(() => {
      const placement = this.placement();
      untracked(() => this.show(placement));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.edits() && this.form.dirty;
  }

  protected edit(): void {
    this.place.open('edit');
  }

  /** Shows the placement as it is saved. */
  protected close(): void {
    this.form.markAsPristine();
    this.show(this.placement());
    this.sent.set(false);
    this.error.set(null);
    this.place.close();
  }

  protected save(): void {
    this.sent.set(true);
    this.form.markAllAsTouched();
    const { kind, periodsPerWeek, sharedActivities } = this.form.getRawValue();
    const { periodsPerWeek: periods, sharedActivities: activities } = this.form.controls;
    // What was typed for a partial inclusion does not count for the others, which do not show it.
    if (!kind || (this.isPartial() && (periods.invalid || activities.invalid))) return;
    if (!this.form.dirty) {
      this.close();
      return;
    }
    const placement: IepPlacement = {
      kind,
      periodsPerWeek: this.isPartial() ? periodsPerWeek : null,
      sharedActivities: (this.isPartial() && sharedActivities.trim()) || null,
    };
    this.error.set(null);
    this.store.save((iep) => this.api.choosePlacement(iep, placement), {
      done: () => this.close(),
      refused: (key) => this.error.set(key),
    });
  }

  private show(placement: IepPlacement | null): void {
    fillUntouched(
      this.form,
      {
        kind: placement?.kind ?? null,
        periodsPerWeek: placement?.periodsPerWeek ?? null,
        sharedActivities: placement?.sharedActivities ?? '',
      },
      [['kind'], ['periodsPerWeek'], ['sharedActivities']],
    );
  }
}
