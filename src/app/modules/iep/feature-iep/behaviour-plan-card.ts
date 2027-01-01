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
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, TextLangDirective, Sentence } from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { Iep } from '../data-access/models';
import {
  IepBehaviour,
  LIKELY_REASONS,
  LikelyReason,
  NamedObjective,
  SECTION_TEXT_MAX,
} from '../data-access/section-models';
import { AccessMark } from '../ui/access-mark';
import { goalsOf } from '../ui/free-points';
import { IEP_STYLES, IepNamesPipe, IepPersonPipe, IepTextPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { fillUntouched, textControl } from './controls';
import { MemberSelect } from './member-select';
import { NamedObjectiveView, SectionCard, SectionEntry } from './section-card';
import { FormFrame, SectionForm, WrittenField } from './section-form';

const TEXTS = ['behaviour', 'replacementBehaviour', 'whatToDo'] as const;

/** One target behaviour: a new one, or one of the plan. */
@Component({
  selector: 'app-behaviour-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DefinitionPicker,
    FormField,
    FormFrame,
    IepTextPipe,
    MatFormField,
    MatOption,
    MatSelect,
    MemberSelect,
    WrittenField,
    TextLangDirective,
  ],
  template: `
    @let id = entry()?.id ?? 'new';
    @let c = form.controls;
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-written-field
        [label]="'iep.behaviour.behaviour' | transloco"
        [inputId]="'behaviour-' + id"
        [control]="c.behaviour"
        [max]="max"
        [required]="true"
      />
      <app-form-field
        [label]="'iep.behaviour.likelyReason' | transloco"
        [for]="'likely-reason-' + id"
        [required]="true"
        [control]="c.likelyReason"
      >
        <mat-form-field>
          <mat-select
            [id]="'likely-reason-' + id"
            [aria-labelledby]="'likely-reason-' + id + '-label'"
            [formControl]="c.likelyReason"
          >
            @for (reason of reasons; track reason) {
              <mat-option [value]="reason">{{
                'iep.behaviour.reasons.' + reason | transloco
              }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
      <app-member-select
        [members]="store.iep()?.careTeam ?? []"
        [current]="entry()?.responsible ?? null"
        [inputId]="'behaviour-responsible-' + id"
        [label]="'iep.behaviour.responsible' | transloco"
        [control]="c.responsibleId"
      />
      <app-form-field
        class="wide"
        [label]="'iep.behaviour.strategies' | transloco"
        [for]="'strategies-' + id"
        [required]="true"
        [hint]="'iep.behaviour.strategiesHint' | transloco"
        [control]="c.strategyIds"
      >
        <app-definition-picker
          type="catalog.teaching_strategy"
          [multiple]="true"
          [inputId]="'strategies-' + id"
          [label]="'iep.behaviour.strategies' | transloco"
          [formControl]="c.strategyIds"
        />
      </app-form-field>
      <app-written-field
        [label]="'iep.behaviour.replacementBehaviour' | transloco"
        [inputId]="'replacement-' + id"
        [control]="c.replacementBehaviour"
        [max]="max"
        [required]="true"
      />
      <app-written-field
        [label]="'iep.behaviour.whatToDo' | transloco"
        [inputId]="'what-to-do-' + id"
        [control]="c.whatToDo"
        [max]="max"
        [required]="true"
      />
      <app-form-field
        class="wide"
        [label]="'iep.behaviour.objective' | transloco"
        [for]="'behaviour-objective-' + id"
        [hint]="'iep.behaviour.objectiveHint' | transloco"
        [control]="c.objectiveId"
      >
        <mat-form-field>
          <mat-select
            [id]="'behaviour-objective-' + id"
            [aria-labelledby]="'behaviour-objective-' + id + '-label'"
            [placeholder]="'iep.behaviour.noObjective' | transloco"
            [formControl]="c.objectiveId"
          >
            <mat-option [value]="null">{{ 'iep.behaviour.noObjective' | transloco }}</mat-option>
            @for (o of objectives(); track o.id) {
              <mat-option [value]="o.id"
                ><bdi>{{ o.performance | iepText }}</bdi></mat-option
              >
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
    </app-form-frame>
  `,
  styles: `
    .wide {
      grid-column: 1 / -1;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class BehaviourForm extends SectionForm {
  /** One of the plan; null for a new one. */
  readonly entry = input<IepBehaviour | null>(null);

  protected readonly max = SECTION_TEXT_MAX;
  protected readonly reasons = LIKELY_REASONS;
  protected readonly form = new FormGroup({
    behaviour: textControl(SECTION_TEXT_MAX),
    likelyReason: new FormControl<LikelyReason | null>(null, Validators.required),
    strategyIds: new FormControl<string[]>([], {
      nonNullable: true,
      validators: Validators.required,
    }),
    responsibleId: new FormControl<string | null>(null, Validators.required),
    replacementBehaviour: textControl(SECTION_TEXT_MAX),
    whatToDo: textControl(SECTION_TEXT_MAX),
    objectiveId: new FormControl<string | null>(null),
  });
  /** The Quantity objectives that are worked on, and the one it is linked to in whatever state. */
  protected readonly objectives = computed((): Pick<NamedObjective, 'id' | 'performance'>[] => {
    const iep = this.store.iep();
    const linked = this.entry()?.objective;
    const open = (iep ? goalsOf(iep) : [])
      .flatMap((g) => g.objectives)
      .filter(
        (o) =>
          o.measurementType === 'Quantity' && o.status !== 'Stopped' && o.status !== 'Mastered',
      );
    return linked && open.every((o) => o.id !== linked.id) ? [linked, ...open] : open;
  });

  constructor() {
    super();
    effect(() => {
      const entry = this.entry();
      if (entry) untracked(() => this.show(entry));
    });
  }

  protected isNew(): boolean {
    return !this.entry();
  }

  protected isThere(iep: Iep): boolean {
    const id = this.entry()?.id;
    return !id || iep.sections.behaviourPlan.entries.some((b) => b.id === id);
  }

  protected send(iep: Iep): Observable<Iep> {
    const typed = this.form.getRawValue();
    return this.api.saveBehaviour(iep, this.entry()?.id ?? null, {
      behaviour: typed.behaviour.trim(),
      likelyReason: typed.likelyReason!,
      strategyIds: typed.strategyIds,
      responsibleId: typed.responsibleId!,
      replacementBehaviour: typed.replacementBehaviour.trim(),
      whatToDo: typed.whatToDo.trim(),
      objectiveId: typed.objectiveId,
    });
  }

  private show(b: IepBehaviour): void {
    fillUntouched(
      this.form,
      {
        behaviour: b.behaviour,
        likelyReason: b.likelyReason,
        strategyIds: b.strategies.map((s) => s.id),
        responsibleId: b.responsible.id,
        replacementBehaviour: b.replacementBehaviour,
        whatToDo: b.whatToDo,
        objectiveId: b.objective?.id ?? null,
      },
      [
        ...TEXTS.map((text) => [text] as const),
        ['likelyReason'],
        ['strategyIds'],
        ['responsibleId'],
        ['objectiveId'],
      ],
    );
  }
}

/** The behaviour plan: an entry for each target behaviour. */
@Component({
  selector: 'app-behaviour-plan-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AccessMark,
    BehaviourForm,
    IepNamesPipe,
    IepNonePipe,
    IepPersonPipe,
    NamedObjectiveView,
    SectionCard,
    SectionEntry,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let i = iep();
    @let plan = i.sections.behaviourPlan;
    <app-section-card
      #card
      section="BehaviourPlan"
      [state]="plan.section"
      [addKey]="i.canEdit ? 'iep.behaviour.add' : null"
      (gone)="gone.emit()"
    >
      <ng-template #adder><app-behaviour-form (closed)="card.close()" /></ng-template>
      @for (b of plan.entries; track b.id) {
        <app-section-entry
          #item
          [entryId]="b.id"
          [name]="b.behaviour"
          [canEdit]="i.canEdit"
          removeKey="iep.behaviour.remove"
          [remove]="remove"
          [isThere]="isThere"
          (removed)="card.focus()"
        >
          <ng-template #editor>
            <app-behaviour-form [entry]="b" (closed)="item.close()" />
          </ng-template>
          <dl class="fields">
            <dt>{{ 'iep.behaviour.likelyReason' | transloco }}</dt>
            <dd>{{ 'iep.behaviour.reasons.' + b.likelyReason | transloco }}</dd>
            <dt>{{ 'iep.behaviour.replacementBehaviour' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ b.replacementBehaviour }}</bdi>
            </dd>
            <dt>{{ 'iep.behaviour.strategies' | transloco }}</dt>
            <dd>
              <app-sentence [names]="b.strategies | iepNames" />
            </dd>
            <dt>{{ 'iep.behaviour.whatToDo' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ b.whatToDo }}</bdi>
            </dd>
            <dt>{{ 'iep.behaviour.responsible' | transloco }}</dt>
            <dd>
              <bdi>{{ b.responsible | iepPerson }}</bdi>&ngsp;<app-access-mark
                [person]="b.responsible"
                [members]="i.careTeam"
              />
            </dd>
            @if (b.objective; as objective) {
              <dt>{{ 'iep.behaviour.objective' | transloco }}</dt>
              <dd><app-named-objective [objective]="objective" /></dd>
            }
          </dl>
        </app-section-entry>
      } @empty {
        <p class="muted">{{ 'iep.behaviour.empty' | iepNone | transloco }}</p>
      }
    </app-section-card>
  `,
  styles: [IEP_STYLES, 'p { margin: 0; }'],
})
export class BehaviourPlanCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);

  readonly iep = input.required<Iep>();
  readonly gone = output<void>();
  private readonly forms = viewChildren(BehaviourForm);

  protected readonly remove = (iep: Iep, id: string) => this.api.removeBehaviour(iep, id);
  protected readonly isThere = (iep: Iep, id: string) =>
    iep.sections.behaviourPlan.entries.some((b) => b.id === id);

  hasUnsavedChanges(): boolean {
    return this.forms().some((f) => f.hasUnsavedChanges());
  }
}
