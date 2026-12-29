import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChildren,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCheckbox, MatCheckboxChange } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, HasUnsavedChanges, Tag, todayIn } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import {
  IepTransitionAction,
  IepTransitionPlan,
  SECTION_TEXT_MAX,
  TRANSITION_TYPES,
  TransitionType,
} from '../data-access/section-models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { fillUntouched, textControl } from './controls';
import { SectionCard, SectionEntry } from './section-card';
import { FormFrame, SectionForm, WrittenField } from './section-form';
import { StaffSearch } from './staff-search';

const day = () => new FormControl('', { nonNullable: true, validators: Validators.required });

/** What the student moves to and when. Saving it the first time starts the plan. */
@Component({
  selector: 'app-transition-plan-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    FormFrame,
    MatFormField,
    MatInput,
    MatOption,
    MatSelect,
  ],
  template: `
    @let c = form.controls;
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-form-field
        [label]="'iep.transition.type' | transloco"
        for="transition-type"
        [required]="true"
        [control]="c.type"
      >
        <mat-form-field>
          <mat-select
            id="transition-type"
            aria-labelledby="transition-type-label"
            [formControl]="c.type"
          >
            @for (type of types; track type) {
              <mat-option [value]="type">{{
                'iep.transition.types.' + type | transloco
              }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'iep.transition.expectedDate' | transloco"
        for="transition-date"
        [required]="true"
        [control]="c.expectedDate"
      >
        <mat-form-field>
          <input
            matInput
            type="date"
            aria-required="true"
            id="transition-date"
            [formControl]="c.expectedDate"
          />
        </mat-form-field>
      </app-form-field>
    </app-form-frame>
  `,
})
export class TransitionPlanForm extends SectionForm {
  /** Null to start one. */
  readonly plan = input<IepTransitionPlan | null>(null);

  protected readonly types = TRANSITION_TYPES;
  protected readonly form = new FormGroup({
    type: new FormControl<TransitionType | null>(null, Validators.required),
    expectedDate: day(),
  });

  constructor() {
    super();
    effect(() => {
      const plan = this.plan();
      if (!plan) return;
      const { type, expectedDate } = plan;
      untracked(() =>
        fillUntouched(this.form, { type, expectedDate: expectedDate ?? '' }, [
          ['type'],
          ['expectedDate'],
        ]),
      );
    });
  }

  protected isNew(): boolean {
    return !this.plan();
  }

  /** Somebody else can have started the plan, or removed it. */
  protected isThere(iep: Iep): boolean {
    return this.isNew() === !iep.sections.transitionPlan.type;
  }

  protected send(iep: Iep): Observable<Iep> {
    const { type, expectedDate } = this.form.getRawValue();
    return this.api.saveTransitionPlan(iep, { type: type!, expectedDate });
  }
}

/** One action of the plan. Whether it is done is ticked where it stands. */
@Component({
  selector: 'app-transition-action-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    FormFrame,
    MatFormField,
    MatInput,
    StaffSearch,
    WrittenField,
  ],
  template: `
    @let id = action()?.id ?? 'new';
    @let c = form.controls;
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-written-field
        [label]="'iep.transition.description' | transloco"
        [inputId]="'action-' + id"
        [control]="c.description"
        [max]="max"
        [required]="true"
      />
      <app-staff-search
        [inputId]="'action-staff-' + id"
        [label]="'iep.transition.responsible' | transloco"
        [hint]="'iep.services.responsibleHint' | transloco"
        [control]="c.responsibleId"
        [current]="action()?.responsible ?? null"
      />
      <app-form-field
        [label]="'iep.transition.dueDate' | transloco"
        [for]="'due-date-' + id"
        [required]="true"
        [control]="c.dueDate"
      >
        <mat-form-field>
          <input
            matInput
            type="date"
            aria-required="true"
            [id]="'due-date-' + id"
            [formControl]="c.dueDate"
          />
        </mat-form-field>
      </app-form-field>
    </app-form-frame>
  `,
})
export class TransitionActionForm extends SectionForm {
  /** Null for a new one. */
  readonly action = input<IepTransitionAction | null>(null);

  protected readonly max = SECTION_TEXT_MAX;
  protected readonly form = new FormGroup({
    description: textControl(SECTION_TEXT_MAX),
    responsibleId: new FormControl<string | null>(null, Validators.required),
    dueDate: day(),
  });

  constructor() {
    super();
    effect(() => {
      const action = this.action();
      if (!action) return;
      const { description, responsible, dueDate } = action;
      untracked(() =>
        fillUntouched(this.form, { description, responsibleId: responsible.id, dueDate }, [
          ['description'],
          ['responsibleId'],
          ['dueDate'],
        ]),
      );
    });
  }

  protected isNew(): boolean {
    return !this.action();
  }

  protected isThere(iep: Iep): boolean {
    const id = this.action()?.id;
    const { type, actions } = iep.sections.transitionPlan;
    return id ? actions.some((a) => a.id === id) : !!type;
  }

  protected send(iep: Iep): Observable<Iep> {
    const { description, responsibleId, dueDate } = this.form.getRawValue();
    return this.api.saveTransitionAction(iep, this.action()?.id ?? null, {
      description: description.trim(),
      responsibleId: responsibleId!,
      dueDate,
    });
  }
}

/** The transition plan: what the student moves to and when, and the actions before it. */
@Component({
  selector: 'app-transition-plan-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    IepNonePipe,
    IepPersonPipe,
    MatCheckbox,
    SectionCard,
    SectionEntry,
    Tag,
    TransitionActionForm,
    TransitionPlanForm,
  ],
  template: `
    @let i = iep();
    @let plan = i.sections.transitionPlan;
    <app-section-card
      #card
      section="TransitionPlan"
      [state]="plan.section"
      [addKey]="
        i.canEdit ? (plan.type ? 'iep.transition.addAction' : 'iep.transition.start') : null
      "
      (gone)="gone.emit()"
    >
      <ng-template #adder>
        @if (plan.type) {
          <app-transition-action-form (closed)="card.close()" />
        } @else {
          <app-transition-plan-form (closed)="card.close()" />
        }
      </ng-template>
      @if (plan.type) {
        <app-section-entry
          #whole
          [name]="'iep.transition.types.' + plan.type | transloco"
          [canEdit]="i.canEdit"
          removeKey="iep.transition.remove"
          [remove]="removePlan"
          [isThere]="hasPlan"
          (removed)="card.focus()"
        >
          <ng-template #editor>
            <app-transition-plan-form [plan]="plan" (closed)="whole.close()" />
          </ng-template>
          <dl class="fields">
            <dt>{{ 'iep.transition.expectedDate' | transloco }}</dt>
            <dd>
              <bdi>{{ plan.expectedDate | appDate }}</bdi>
            </dd>
          </dl>
        </app-section-entry>
        @for (a of plan.actions; track a.id) {
          <app-section-entry
            #item
            class="action"
            [entryId]="a.id"
            [name]="a.description"
            [canEdit]="i.canEdit"
            removeKey="iep.transition.removeAction"
            [remove]="removeAction"
            [isThere]="hasAction"
            (removed)="card.focus()"
          >
            @if (a.isDone) {
              <app-tag mark tone="success">{{ 'iep.transition.done' | transloco }}</app-tag>
            } @else if (!i.ended && a.dueDate < today()) {
              <app-tag mark tone="problem">{{ 'iep.transition.overdue' | transloco }}</app-tag>
            }
            <ng-template #editor>
              <app-transition-action-form [action]="a" (closed)="item.close()" />
            </ng-template>
            <dl class="fields">
              <dt>{{ 'iep.transition.responsible' | transloco }}</dt>
              <dd>{{ a.responsible | iepPerson }}</dd>
              <dt>{{ 'iep.transition.dueDate' | transloco }}</dt>
              <dd>
                <bdi>{{ a.dueDate | appDate }}</bdi>
              </dd>
              @if (a.isDone) {
                <dt>{{ 'iep.transition.doneBy' | transloco }}</dt>
                <dd>
                  {{ a.doneBy | iepPerson }} · <bdi>{{ a.doneAt | appDate }}</bdi>
                </dd>
              }
            </dl>
            @if (i.canEdit) {
              <!-- It keeps the focus while it is saved. -->
              <mat-checkbox
                disabledInteractive
                [checked]="a.isDone"
                [disabled]="store.busy()"
                (change)="tick(item, a, $event)"
              >
                {{ 'iep.transition.done' | transloco }}
                <span class="cdk-visually-hidden">{{ a.description }}</span>
              </mat-checkbox>
            }
          </app-section-entry>
        } @empty {
          <p class="muted">{{ 'iep.transition.noActions' | iepNone | transloco }}</p>
        }
      } @else {
        <p class="muted">{{ 'iep.transition.empty' | iepNone | transloco }}</p>
      }
    </app-section-card>
  `,
  styles: [IEP_STYLES, 'p { margin: 0; }'],
})
export class TransitionPlanCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly settings = inject(EffectiveSettingsService);
  protected readonly store = inject(IepStore);

  readonly iep = input.required<Iep>();
  readonly gone = output<void>();
  private readonly plans = viewChildren(TransitionPlanForm);
  private readonly actions = viewChildren(TransitionActionForm);

  /** Where the school is, which can be a day away from the computer. */
  protected readonly today = computed(() => todayIn(this.settings.timeZone()));

  protected readonly removePlan = (iep: Iep) => this.api.removeTransitionPlan(iep);
  protected readonly hasPlan = (iep: Iep) => !!iep.sections.transitionPlan.type;
  protected readonly removeAction = (iep: Iep, id: string) =>
    this.api.removeTransitionAction(iep, id);
  protected readonly hasAction = (iep: Iep, id: string) =>
    iep.sections.transitionPlan.actions.some((a) => a.id === id);

  hasUnsavedChanges(): boolean {
    return [...this.plans(), ...this.actions()].some((f) => f.hasUnsavedChanges());
  }

  protected tick(
    entry: SectionEntry,
    { id, isDone }: IepTransitionAction,
    { checked, source }: MatCheckboxChange,
  ): void {
    entry.send((iep) => this.api.tickTransitionAction(iep, id, checked), {
      // The box shows what is saved, not what was tried.
      refused: () => (source.checked = isDone),
    });
  }
}
