import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  listText,
  translationChanges,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepObjective, MeasurementType, NOTE_MAX, ObjectiveOffer } from '../data-access/models';
import { freePoints, objectiveOf } from '../ui/free-points';
import { IEP_STYLES } from '../ui/iep-ui';
import { textControl } from './controls';
import {
  fillTarget,
  fillValues,
  measureBy,
  objectiveValuesForm,
  toTarget,
  toValues,
} from './objective-values-form';
import { WrittenField } from './section-form';

/**
 * How an objective is measured, its target, mastery rule, strategy and priority, and the points it covers. Of a Mastered one only the
 * target and the mastery rule.
 */
@Component({
  selector: 'app-objective-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DefinitionPicker,
    FormField,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatInput,
    MatOption,
    MatSelect,
    WrittenField,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let id = objective().id;
    @let c = form.controls;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (isFlagGone()) {
        <p class="alert alert-warning" role="status" [id]="'gone-' + id">
          {{ 'iep.review.gone' | transloco }}
        </p>
      } @else if (objective().reviewFlags.length) {
        <p class="muted">
          {{
            (answers() ? 'iep.review.changeHint' : 'iep.review.editHint')
              | transloco: { kinds: kinds() }
          }}
        </p>
      }
      <div class="form-grid">
        @if (isWhole()) {
          <app-form-field
            [label]="'iep.objectives.measurementType' | transloco"
            [for]="'type-' + id"
            [required]="true"
            [control]="c.measurementType"
          >
            <mat-form-field>
              <mat-select
                [id]="'type-' + id"
                [aria-labelledby]="'type-' + id + '-label'"
                formControlName="measurementType"
                (selectionChange)="chooseType($event.value)"
              >
                @for (type of types; track type) {
                  <mat-option [value]="type">{{
                    'iep.measurementTypes.' + type | transloco
                  }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        }
        <app-form-field
          [label]="'iep.objectives.target' | transloco"
          [for]="'target-' + id"
          [required]="true"
          [hint]="'iep.objectives.targetHints.' + c.measurementType.value | transloco"
          [control]="c.target"
        >
          <mat-form-field>
            <input
              matInput
              type="number"
              step="any"
              dir="ltr"
              aria-required="true"
              [id]="'target-' + id"
              formControlName="target"
            />
          </mat-form-field>
        </app-form-field>
        @if (isWhole() && c.measurementType.value === 'Quantity') {
          @for (u of units; track u.key) {
            <app-form-field
              [label]="
                ('iep.objectives.unit' | transloco) +
                ' (' +
                ('definitions.lang.' + u.lang | transloco) +
                ')'
              "
              [for]="u.key + '-' + id"
              [required]="true"
              [control]="c[u.key]"
            >
              <mat-form-field>
                <input
                  matInput
                  autocomplete="off"
                  aria-required="true"
                  [attr.lang]="u.lang"
                  [attr.dir]="u.lang === 'ar' ? 'rtl' : 'ltr'"
                  [id]="u.key + '-' + id"
                  [formControlName]="u.key"
                />
              </mat-form-field>
            </app-form-field>
          }
          <app-form-field
            [label]="'iep.objectives.direction' | transloco"
            [for]="'direction-' + id"
            [required]="true"
            [control]="c.direction"
          >
            <mat-form-field>
              <mat-select
                [id]="'direction-' + id"
                [aria-labelledby]="'direction-' + id + '-label'"
                formControlName="direction"
              >
                @for (d of directions; track d) {
                  <mat-option [value]="d">{{ 'iep.directions.' + d | transloco }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        } @else if (isWhole() && c.measurementType.value === 'PercentCorrect') {
          <app-form-field
            [label]="'iep.objectives.trials' | transloco"
            [for]="'trials-' + id"
            [hint]="'iep.objectives.trialsHint' | transloco"
            [control]="c.trials"
          >
            <mat-form-field>
              <input
                matInput
                type="number"
                dir="ltr"
                [id]="'trials-' + id"
                formControlName="trials"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'iep.objectives.minimumAttempts' | transloco"
            [for]="'attempts-' + id"
            [hint]="'iep.objectives.minimumAttemptsHint' | transloco"
            [control]="c.minimumAttempts"
          >
            <mat-form-field>
              <input
                matInput
                type="number"
                dir="ltr"
                [id]="'attempts-' + id"
                formControlName="minimumAttempts"
              />
            </mat-form-field>
          </app-form-field>
        }
        <app-form-field
          [label]="'iep.settings.masterySessions' | transloco"
          [for]="'sessions-' + id"
          [required]="true"
          [control]="c.masterySessions"
        >
          <mat-form-field>
            <input
              matInput
              type="number"
              dir="ltr"
              aria-required="true"
              [id]="'sessions-' + id"
              formControlName="masterySessions"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'iep.settings.masteryConsecutive' | transloco"
          [for]="'order-' + id"
          [required]="true"
          [control]="c.masteryConsecutive"
        >
          <mat-form-field>
            <mat-select
              [id]="'order-' + id"
              [aria-labelledby]="'order-' + id + '-label'"
              formControlName="masteryConsecutive"
            >
              @for (inARow of [true, false]; track inARow) {
                <mat-option [value]="inARow">{{ 'iep.order.' + inARow | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        @if (isWhole()) {
          <app-form-field
            [label]="'iep.objectives.strategy' | transloco"
            [for]="'strategy-' + id"
            [control]="c.strategyId"
          >
            <app-definition-picker
              type="catalog.teaching_strategy"
              formControlName="strategyId"
              [inputId]="'strategy-' + id"
              [label]="'iep.objectives.strategy' | transloco"
            />
          </app-form-field>
          <app-form-field
            [label]="'iep.priority' | transloco"
            [for]="'priority-' + id"
            [hint]="'iep.objectives.priorityHint' | transloco"
            [control]="c.priority"
          >
            <mat-form-field>
              <input
                matInput
                type="number"
                dir="ltr"
                [id]="'priority-' + id"
                formControlName="priority"
              />
            </mat-form-field>
          </app-form-field>
        }
      </div>
      @if (needsReason()) {
        <div class="reason">
          <app-written-field
            [label]="'iep.objectives.targetReason' | transloco"
            [inputId]="'target-reason-' + id"
            [control]="reason"
            [max]="max"
            [required]="true"
          />
          <p class="muted">{{ 'iep.actions.reasonToGuardians' | transloco }}</p>
        </div>
      }
      @if (isWhole()) {
        <fieldset>
          <legend>{{ 'iep.objectives.covers' | transloco }}</legend>
          <p class="muted">{{ 'iep.objectives.coversHint' | transloco }}</p>
          @for (p of points(); track p.id) {
            <div>
              <mat-checkbox [checked]="covers(p.id)" (change)="cover(p.id, $event.checked)"
                ><bdi>{{ p | localName }}</bdi></mat-checkbox
              >
            </div>
          } @empty {
            <p class="muted">{{ 'iep.objectives.noPoints' | transloco }}</p>
          }
          @if (offer.failed()) {
            <app-load-failed (retry)="offer.reload()" />
            @if (hasUnknown()) {
              <p class="unknown" [id]="'unknown-' + id">
                {{ 'iep.objectives.pointsUnknown' | transloco }}
              </p>
            }
          } @else if (offer.loading()) {
            <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
          }
        </fieldset>
        <p class="muted">
          {{
            'iep.objectives.' +
              (objective().isBaselineCorrected ? 'baselineStays' : 'baselineReadAgain') | transloco
          }}
        </p>
      } @else {
        <p class="muted">{{ 'iep.objectives.staysMastered' | transloco }}</p>
      }
      <div class="form-actions">
        <button matButton type="button" [appWaits]="store.busy()" (click)="closed.emit()">
          {{ 'common.cancel' | transloco }}
        </button>
        <!-- A point that was ticked is known again only when the offer is there. -->
        <button
          matButton="filled"
          type="submit"
          [disabled]="hasUnknown() || isFlagGone()"
          [appWaits]="store.busy() || isReadingOffer()"
          [attr.aria-describedby]="
            isFlagGone() ? 'gone-' + id : hasUnknown() ? 'unknown-' + id : null
          "
        >
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: [
    IEP_STYLES,
    `
      fieldset {
        margin: 16px 0 0;
        padding: 0;
        border: 0;
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
      legend {
        padding: 0;
        font-size: 13px;
        font-weight: 500;
      }
      p {
        margin: 4px 0;
      }
      .reason {
        margin-block-start: 16px;
      }
      .unknown {
        font-size: 12px;
        color: var(--color-danger);
      }
    `,
  ],
})
export class ObjectiveForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly store = inject(IepStore);

  readonly objective = input.required<IepObjective>();
  /** The review flag for which this was opened; null for none. */
  readonly answers = input<string | null>(null);
  readonly closed = output<void>();

  protected readonly types = ['Rating', 'Quantity', 'PercentCorrect'] as const;
  protected readonly directions = ['HigherIsBetter', 'LowerIsBetter'] as const;
  protected readonly units = [
    { key: 'unitAr', lang: 'ar' },
    { key: 'unitEn', lang: 'en' },
  ] as const;
  protected readonly form = objectiveValuesForm();
  protected readonly max = NOTE_MAX;
  /** Why the target changes. */
  protected readonly reason = textControl(NOTE_MAX);
  /** Everything of it can be changed. */
  protected readonly isWhole = computed(() => this.objective().canEdit);
  protected readonly error = signal<string | null>(null);

  /** It cleared or was dismissed since the form was opened for it: what is saved now would answer nothing. */
  protected readonly isFlagGone = computed(() => {
    const id = this.answers();
    return id !== null && !this.objective().reviewFlags.some((f) => f.id === id);
  });
  /** The flags that another target or rule answers: every open one. */
  protected readonly kinds = computed(() => {
    this.translations();
    const names = this.objective().reviewFlags.map((f) =>
      this.transloco.translate<string>(`iep.review.kinds.${f.kind}`),
    );
    return listText(names, this.language.code());
  });

  private readonly free = computed(() => {
    const iep = this.store.iep();
    return iep ? freePoints(iep) : [];
  });
  /** The catalog says which points one of its objectives can take. One in own words can take each. */
  protected readonly offer = Loaded.following<ObjectiveOffer>(() => {
    const iep = this.store.iep();
    return iep && this.isWhole() && this.objective().catalogObjectiveId && this.free().length
      ? this.api.objectiveOffer(iep.id, [])
      : null;
  });
  /** What it covers, and what it could. */
  protected readonly points = computed(() => {
    const { id, catalogObjectiveId, points } = this.objective();
    if (!catalogObjectiveId) return [...points, ...this.free()];
    const offer = this.offer.value();
    const entry = [...(offer?.objectives ?? []), ...(offer?.otherAges ?? [])].find(
      (o) => o.objectiveId === id,
    );
    return [...points, ...this.free().filter((p) => entry?.pointIds.includes(p.id))];
  });
  /** What was ticked or unticked here, and not saved: what somebody else changes meanwhile stays. */
  private readonly changed = signal<ReadonlyMap<string, boolean>>(new Map());
  /** A point that was ticked still waits, and without the offer nobody knows whether the objective can take it. */
  protected readonly hasUnknown = computed(() => {
    if (!this.offer.failed()) return false;
    const known = new Set(this.points().map((p) => p.id));
    return this.free().some((p) => this.changed().get(p.id) && !known.has(p.id));
  });

  /** Nobody knows yet which points it can cover. */
  protected readonly isReadingOffer = computed(() => this.isWhole() && this.offer.loading());

  constructor() {
    const { minimumAttempts, trials } = this.form.controls;
    minimumAttempts.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => trials.updateValueAndValidity());
    effect(() => {
      const objective = this.objective();
      untracked(() => {
        if (!this.isWhole()) return fillTarget(this.form, objective);
        const { measurementType, strategyId, priority } = this.form.controls;
        for (const control of [measurementType, strategyId, priority]) control.enable();
        fillValues(this.form, objective);
      });
    });
  }

  /** Another target in the same measure on an Active IEP: that is what a progress report tells the guardians. */
  protected needsReason(): boolean {
    const { isPending, target, measurementType, unit } = this.objective();
    if (this.store.iep()?.status !== 'Active' || isPending) return false;
    const v = this.form.getRawValue();
    const isSameMeasure =
      v.measurementType === measurementType &&
      (measurementType !== 'Quantity' ||
        (v.unitAr.trim() === (unit?.ar ?? '') && v.unitEn.trim() === (unit?.en ?? '')));
    return isSameMeasure && v.target !== null && v.target !== target;
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.changed().size > 0;
  }

  protected chooseType(type: MeasurementType): void {
    measureBy(this.form, type, this.objective());
  }

  protected covers(id: string): boolean {
    return this.changed().get(id) ?? this.isCovered(id);
  }

  protected cover(id: string, checked: boolean): void {
    this.changed.update((changed) => {
      const next = new Map(changed);
      if (checked === this.isCovered(id)) next.delete(id);
      else next.set(id, checked);
      return next;
    });
  }

  protected save(): void {
    if (this.isReadingOffer() || this.hasUnknown()) return;
    this.form.markAllAsTouched();
    const needsReason = this.needsReason();
    if (needsReason) this.reason.markAsTouched();
    if (this.form.invalid || (needsReason && this.reason.invalid)) {
      this.error.set('validation.failed');
      return;
    }
    if (!this.hasUnsavedChanges()) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    const objective = this.objective();
    const { id } = objective;
    const covered = this.points()
      .map((p) => p.id)
      .filter((point) => this.covers(point));
    const values = this.isWhole() ? toValues(this.form, covered) : toTarget(this.form, objective);
    const reason = needsReason ? this.reason.value.trim() : undefined;
    const answers = this.answers() ?? undefined;
    this.store.save((iep) => this.api.changeObjective(iep, id, values, reason, answers), {
      done: () => this.closed.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => !!objectiveOf(iep, id)?.canEditTarget,
    });
  }

  private isCovered(id: string): boolean {
    return this.objective().points.some((p) => p.id === id);
  }
}
