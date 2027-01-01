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
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, Tag, TextLangDirective } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { Iep, IepObjective } from '../data-access/models';
import {
  CONTACT_MAX,
  FamilyContact,
  IepFamilyPractice,
  SECTION_LONG_TEXT_MAX,
} from '../data-access/section-models';
import { goalsOf } from '../ui/free-points';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { fillUntouched } from './controls';
import { DoneMarks } from './done-marks';
import { NamedObjectiveView, SectionCard, SectionEntry } from './section-card';
import { FormFrame, SectionForm, WrittenField } from './section-form';
import { TextPair, fillPair, pairOf, textPair } from './text-pair';

/** The objectives that the family can practise: approved, worked on, and not in the family role yet. */
const toPractise = (iep: Iep): IepObjective[] => {
  const known = new Set(iep.sections.familyRole.practices.map((p) => p.objective.id));
  return goalsOf(iep)
    .flatMap((g) => g.objectives)
    .filter(
      (o) => !o.isPending && o.status !== 'Stopped' && o.status !== 'Mastered' && !known.has(o.id),
    );
};

const optional = (max: number) =>
  new FormControl('', { nonNullable: true, validators: Validators.maxLength(max) });

/** How the school contacts the family and how often, and what the family was told. */
@Component({
  selector: 'app-family-contact-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    FormFrame,
    MatFormField,
    MatInput,
    WrittenField,
  ],
  template: `
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      @for (name of short; track name) {
        <app-form-field
          [label]="'iep.family.' + name | transloco"
          [for]="'family-' + name"
          [hint]="'iep.family.' + name + 'Hint' | transloco"
          [control]="form.controls[name]"
        >
          <mat-form-field>
            <input
              matInput
              dir="auto"
              autocomplete="off"
              [id]="'family-' + name"
              [formControl]="form.controls[name]"
            />
          </mat-form-field>
        </app-form-field>
      }
      <app-written-field
        [label]="'iep.family.guidance' | transloco"
        inputId="family-guidance"
        [control]="form.controls.guidance"
        [max]="max"
        [rows]="3"
      />
    </app-form-frame>
  `,
})
export class FamilyContactForm extends SectionForm {
  readonly contact = input.required<FamilyContact>();

  protected readonly max = SECTION_LONG_TEXT_MAX;
  protected readonly short = ['contactHow', 'contactHowOften'] as const;
  protected readonly form = new FormGroup({
    contactHow: optional(CONTACT_MAX),
    contactHowOften: optional(CONTACT_MAX),
    guidance: optional(SECTION_LONG_TEXT_MAX),
  });

  constructor() {
    super();
    effect(() => {
      const { contactHow, contactHowOften, guidance } = this.contact();
      untracked(() =>
        fillUntouched(
          this.form,
          {
            contactHow: contactHow ?? '',
            contactHowOften: contactHowOften ?? '',
            guidance: guidance ?? '',
          },
          [['contactHow'], ['contactHowOften'], ['guidance']],
        ),
      );
    });
  }

  protected isNew(): boolean {
    return false;
  }

  protected isThere(): boolean {
    return true;
  }

  protected send(iep: Iep): Observable<Iep> {
    const { contactHow, contactHowOften, guidance } = this.form.getRawValue();
    return this.api.changeFamilyContact(iep, {
      contactHow: contactHow.trim() || null,
      contactHowOften: contactHowOften.trim() || null,
      guidance: guidance.trim() || null,
    });
  }
}

/** What the family does at home for one objective, in one language at least. A new one asks for the objective too. */
@Component({
  selector: 'app-family-practice-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    FormFrame,
    IepTextPipe,
    MatFormField,
    MatOption,
    MatSelect,
    TextPair,
    TextLangDirective,
  ],
  template: `
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      @if (!practice()) {
        <app-form-field
          class="wide"
          [label]="'iep.family.objective' | transloco"
          for="practice-objective"
          [required]="true"
          [control]="form.controls.objectiveId"
        >
          <mat-form-field>
            <mat-select
              id="practice-objective"
              aria-labelledby="practice-objective-label"
              [formControl]="form.controls.objectiveId"
            >
              @for (o of objectives(); track o.id) {
                <mat-option [value]="o.id"
                  ><bdi>{{ o.performance | iepText }}</bdi></mat-option
                >
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
      }
      <app-text-pair
        class="wide"
        [form]="form.controls.instruction"
        [label]="'iep.family.instruction' | transloco"
        [hint]="'iep.family.instructionHint' | transloco"
        name="instruction"
        [idSuffix]="practice()?.id ?? 'new'"
        [showsMissing]="sent()"
      />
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
export class FamilyPracticeForm extends SectionForm {
  /** Null for a new one. */
  readonly practice = input<IepFamilyPractice | null>(null);

  protected readonly form = new FormGroup({
    objectiveId: new FormControl<string | null>(null, Validators.required),
    instruction: textPair(SECTION_LONG_TEXT_MAX),
  });
  protected readonly objectives = computed(() => {
    const iep = this.store.iep();
    return iep ? toPractise(iep) : [];
  });

  constructor() {
    super();
    effect(() => {
      const practice = this.practice();
      if (!practice) return;
      untracked(() => {
        this.form.controls.objectiveId.disable();
        fillPair(this.form.controls.instruction, practice.instruction);
      });
    });
  }

  protected isNew(): boolean {
    return !this.practice();
  }

  protected isThere(iep: Iep): boolean {
    const id = this.practice()?.id;
    return id
      ? iep.sections.familyRole.practices.some((p) => p.id === id)
      : toPractise(iep).length > 0;
  }

  protected send(iep: Iep): Observable<Iep> {
    const instruction = pairOf(this.form.controls.instruction);
    const practice = this.practice();
    return practice
      ? this.api.changeFamilyPractice(iep, practice.id, instruction)
      : this.api.addFamilyPractice(iep, {
          objectiveId: this.form.controls.objectiveId.value!,
          instruction,
        });
  }
}

/** The family role: the objectives to practise at home, the contact with the family, and what the family marked done. */
@Component({
  selector: 'app-family-role-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    DoneMarks,
    FamilyContactForm,
    FamilyPracticeForm,
    IepNonePipe,
    IepTextPipe,
    MatButton,
    NamedObjectiveView,
    SectionCard,
    SectionEntry,
    Tag,
    TextLangDirective,
  ],
  template: `
    @let i = iep();
    @let role = i.sections.familyRole;
    <app-section-card
      #card
      section="FamilyRole"
      [state]="role.section"
      [addKey]="canAdd() ? 'iep.family.add' : null"
      (gone)="gone.emit()"
    >
      <ng-template #adder><app-family-practice-form (closed)="card.close()" /></ng-template>
      <app-section-entry #contact [name]="'iep.family.contact' | transloco" [canEdit]="i.canEdit">
        <ng-template #editor>
          <app-family-contact-form [contact]="role" (closed)="contact.close()" />
        </ng-template>
        <dl class="fields">
          @for (name of texts; track name) {
            <dt>{{ 'iep.family.' + name | transloco }}</dt>
            <dd class="text">
              <bdi>{{ role[name] ?? '—' }}</bdi>
            </dd>
          }
        </dl>
      </app-section-entry>
      @for (p of role.practices; track p.id) {
        <app-section-entry
          #item
          class="practice"
          [entryId]="p.id"
          [name]="p.objective.performance | iepText"
          [canEdit]="i.canEdit"
          removeKey="iep.family.remove"
          [remove]="remove"
          [isThere]="isThere"
          (removed)="card.focus()"
        >
          <app-named-objective mark [objective]="p.objective" [showsName]="false" />
          <ng-template #editor>
            <app-family-practice-form [practice]="p" (closed)="item.close()" />
          </ng-template>
          <dl class="fields">
            <dt>{{ 'iep.family.instruction' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ p.instruction | iepText }}</bdi>
            </dd>
          </dl>
          @if (p.isPrefilled) {
            <p>
              <app-tag>{{ 'iep.family.prefilled' | transloco }}</app-tag>
            </p>
          }
        </app-section-entry>
      } @empty {
        <p class="muted">{{ 'iep.family.empty' | iepNone | transloco }}</p>
      }
      @if (role.doneMarks; as marks) {
        <app-done-marks [iepId]="i.id" [marks]="marks" />
      }
      @if (i.canEdit && i.status === 'Active') {
        <p>
          <a
            matButton="outlined"
            routerLink="/conversations/activity-request"
            [queryParams]="{ studentId: i.student.id }"
            >{{ 'iep.family.askFamily' | transloco }}</a
          >
        </p>
      }
    </app-section-card>
  `,
  styles: [IEP_STYLES, 'p { margin: 8px 0 0; }'],
})
export class FamilyRoleCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);

  readonly iep = input.required<Iep>();
  readonly gone = output<void>();
  private readonly contacts = viewChildren(FamilyContactForm);
  private readonly practices = viewChildren(FamilyPracticeForm);

  protected readonly texts = ['contactHow', 'contactHowOften', 'guidance'] as const;
  protected readonly canAdd = computed(() => {
    const iep = this.iep();
    return iep.canEdit && toPractise(iep).length > 0;
  });
  protected readonly remove = (iep: Iep, id: string) => this.api.removeFamilyPractice(iep, id);
  protected readonly isThere = (iep: Iep, id: string) =>
    iep.sections.familyRole.practices.some((p) => p.id === id);

  hasUnsavedChanges(): boolean {
    return [...this.contacts(), ...this.practices()].some((f) => f.hasUnsavedChanges());
  }
}
