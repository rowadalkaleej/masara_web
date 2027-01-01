import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, TextLangDirective } from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { LocalTextPipe } from '../ui/local-text';
import { AcademicAreas } from './academic-areas';
import { Draft, ItemDraft, Problem, isBlank, toEntryName } from './checklist-draft';

const TYPES = ['YesNo', 'Rating', 'Quantity'] as const;
const DIRECTIONS = ['HigherIsBetter', 'LowerIsBetter'] as const;

/** The fields shown here, each with its label. A problem with one of them is shown next to it. */
export const ITEM_FIELDS = {
  name: 'catalog.checklists.itemName',
  type: 'catalog.fields.type',
  unit: 'catalog.fields.unit',
  target: 'catalog.fields.target',
  direction: 'catalog.fields.direction',
  ageFromMonths: 'catalog.fields.ageFromMonths',
  ageToMonths: 'catalog.fields.ageToMonths',
  skillArea: 'catalog.fields.skillArea',
  goal: 'catalog.goals.singular',
  subject: 'catalog.fields.subject',
  strategy: 'catalog.fields.suggestedStrategy',
  homeActivity: 'catalog.fields.homeActivity',
} as const;

type Field = keyof typeof ITEM_FIELDS;
type TextField = 'name' | 'unit' | 'goal' | 'homeActivity';

const text = () =>
  new FormGroup({
    ar: new FormControl('', { nonNullable: true }),
    en: new FormControl('', { nonNullable: true }),
  });

/** The fields of the item that is open. Every change goes out at once, so nothing is lost when it is closed. */
@Component({
  selector: 'app-checklist-item-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    LocalTextPipe,
    FormField,
    DefinitionPicker,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    TextLangDirective,
  ],
  template: `
    <ng-template #texts let-name let-required="required" let-long="long">
      @let key = textField(name);
      <app-form-field
        class="wide"
        [label]="labels[key] | transloco"
        [for]="'item-' + key"
        [required]="required"
        [control]="form.controls[key]"
        [hint]="hints[key] ? (hints[key] | transloco) : undefined"
      >
        <div class="pair">
          @for (lang of langs; track lang) {
            <mat-form-field>
              @if (long) {
                <textarea
                  matInput
                  rows="2"
                  [id]="'item-' + key + (lang === 'en' ? '-en' : '')"
                  [formControl]="textControl(key, lang)"
                  [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                  [attr.lang]="lang"
                  [placeholder]="'definitions.lang.' + lang | transloco"
                  [attr.aria-label]="
                    (labels[key] | transloco) + ' · ' + ('definitions.lang.' + lang | transloco)
                  "
                ></textarea>
              } @else {
                <input
                  matInput
                  autocomplete="off"
                  [id]="'item-' + key + (lang === 'en' ? '-en' : '')"
                  [formControl]="textControl(key, lang)"
                  [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                  [attr.lang]="lang"
                  [placeholder]="'definitions.lang.' + lang | transloco"
                  [attr.aria-label]="
                    (labels[key] | transloco) + ' · ' + ('definitions.lang.' + lang | transloco)
                  "
                />
              }
            </mat-form-field>
          }
        </div>
      </app-form-field>
    </ng-template>

    @if (item().id) {
      <p class="muted">{{ 'catalog.checklists.sharedNote' | transloco }}</p>
    }
    <div class="form-grid" [formGroup]="form">
      <ng-container
        [ngTemplateOutlet]="texts"
        [ngTemplateOutletContext]="{ $implicit: 'name', required: true }"
      />
      <app-form-field
        [label]="labels.skillArea | transloco"
        for="item-skillArea"
        [required]="true"
        [control]="form.controls.skillArea"
      >
        <app-definition-picker
          #area
          inputId="item-skillArea"
          formControlName="skillArea"
          type="catalog.skill_area"
          [label]="labels.skillArea | transloco"
        />
      </app-form-field>
      <app-form-field
        [label]="'catalog.fields.section' | transloco"
        for="item-section"
        [hint]="'catalog.checklists.sectionHint' | transloco"
      >
        <mat-form-field>
          <mat-select
            id="item-section"
            aria-labelledby="item-section-label"
            [value]="sectionKey()"
            (selectionChange)="moved.emit($event.value)"
          >
            @for (section of sections(); track section.key) {
              <mat-option [value]="section.key"
                ><bdi>{{
                  (section.name | localText) || ('catalog.checklists.unnamedSection' | transloco)
                }}</bdi></mat-option
              >
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="labels.type | transloco"
        for="item-type"
        [required]="true"
        [control]="form.controls.type"
      >
        <mat-form-field>
          <mat-select id="item-type" aria-labelledby="item-type-label" formControlName="type">
            @for (type of types; track type) {
              <mat-option [value]="type">{{
                'catalog.values.skillItemTypes.' + type | transloco
              }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
      @if (item().type === 'Quantity') {
        <app-form-field
          [label]="labels.target | transloco"
          for="item-target"
          [required]="true"
          [control]="form.controls.target"
        >
          <mat-form-field>
            <input
              matInput
              type="number"
              id="item-target"
              formControlName="target"
              min="0"
              step="any"
              dir="ltr"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="labels.direction | transloco"
          for="item-direction"
          [required]="true"
          [control]="form.controls.direction"
        >
          <mat-form-field>
            <mat-select
              id="item-direction"
              aria-labelledby="item-direction-label"
              formControlName="direction"
            >
              @for (direction of directions; track direction) {
                <mat-option [value]="direction">{{
                  'catalog.values.directions.' + direction | transloco
                }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <ng-container
          [ngTemplateOutlet]="texts"
          [ngTemplateOutletContext]="{ $implicit: 'unit', required: true }"
        />
      }
      <app-form-field
        [label]="labels.ageFromMonths | transloco"
        for="item-ageFromMonths"
        [control]="form.controls.ageFromMonths"
        [hint]="'catalog.skillItems.agesHint' | transloco"
      >
        <mat-form-field>
          <input
            matInput
            type="number"
            id="item-ageFromMonths"
            formControlName="ageFromMonths"
            min="0"
            dir="ltr"
          />
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="labels.ageToMonths | transloco"
        for="item-ageToMonths"
        [control]="form.controls.ageToMonths"
      >
        <mat-form-field>
          <input
            matInput
            type="number"
            id="item-ageToMonths"
            formControlName="ageToMonths"
            min="0"
            dir="ltr"
          />
        </mat-form-field>
      </app-form-field>
      <ng-container
        [ngTemplateOutlet]="texts"
        [ngTemplateOutletContext]="{ $implicit: 'goal', required: false }"
      />
      @if (hasGoal()) {
        @if (needsSubject()) {
          <app-form-field
            [label]="labels.subject | transloco"
            for="item-subject"
            [required]="true"
            [control]="form.controls.subject"
            [hint]="'catalog.goals.subjectHint' | transloco"
          >
            <app-definition-picker
              inputId="item-subject"
              formControlName="subject"
              type="education.subject"
              [label]="labels.subject | transloco"
            />
          </app-form-field>
        }
        <app-form-field
          [label]="labels.strategy | transloco"
          for="item-strategy"
          [control]="form.controls.strategy"
        >
          <app-definition-picker
            inputId="item-strategy"
            formControlName="strategy"
            type="catalog.teaching_strategy"
            [label]="labels.strategy | transloco"
          />
        </app-form-field>
        <ng-container
          [ngTemplateOutlet]="texts"
          [ngTemplateOutletContext]="{ $implicit: 'homeActivity', required: false, long: true }"
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 12px;
    }
    p {
      margin: 0 0 12px;
      font-size: 13px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    @media (max-width: 768px) {
      .pair {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ChecklistItemForm implements OnInit {
  private readonly areas = inject(AcademicAreas);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly item = input.required<ItemDraft>();
  readonly sections = input.required<Draft>();
  /** The section the item is in. */
  readonly sectionKey = input.required<number>();
  readonly problems = input.required<readonly Problem[]>();

  readonly changed = output<Partial<ItemDraft>>();
  /** The key of the section it goes to. */
  readonly moved = output<number>();

  protected readonly labels: Readonly<Record<Field, string>> = ITEM_FIELDS;
  protected readonly hints: Readonly<Record<string, string>> = {
    unit: 'catalog.skillItems.unitHint',
    goal: 'catalog.checklists.goalHint',
    homeActivity: 'catalog.checklists.homeActivityHint',
  };
  protected readonly langs = ['ar', 'en'] as const;
  protected readonly types = TYPES;
  protected readonly directions = DIRECTIONS;

  protected readonly form = new FormGroup({
    name: text(),
    type: new FormControl('', { nonNullable: true }),
    unit: text(),
    target: new FormControl<number | null>(null),
    direction: new FormControl<string | null>(null),
    ageFromMonths: new FormControl<number | null>(null),
    ageToMonths: new FormControl<number | null>(null),
    skillArea: new FormControl<string | null>(null),
    goal: text(),
    subject: new FormControl<string | null>(null),
    strategy: new FormControl<string | null>(null),
    homeActivity: text(),
  });

  protected readonly hasGoal = computed(() => !isBlank(this.item().goal));
  protected readonly needsSubject = computed(
    () =>
      this.areas.needsSubject(this.item()) || this.problems().some((p) => p.field === 'subject'),
  );
  private readonly area = viewChild<DefinitionPicker>('area');

  constructor() {
    // The validators keep an error on its field when that is put on the page later; the effect shows a change.
    for (const [field, control] of Object.entries<AbstractControl>(this.form.controls)) {
      control.setValidators(() => this.errorOf(field));
    }
    effect(() => {
      for (const [field, control] of Object.entries<AbstractControl>(this.form.controls)) {
        const error = this.errorOf(field);
        if (error || control.errors) control.setErrors(error);
      }
    });
    afterNextRender(() => this.focus(this.problems()[0]?.field ?? 'name'));
  }

  ngOnInit(): void {
    const item = this.item();
    this.form.setValue(
      {
        name: item.name,
        type: item.type,
        unit: item.unit,
        target: item.target,
        direction: item.direction,
        ageFromMonths: item.ageFromMonths,
        ageToMonths: item.ageToMonths,
        skillArea: item.skillArea?.id ?? null,
        goal: item.goal,
        subject: item.subject,
        strategy: item.strategy,
        homeActivity: item.homeActivity,
      },
      { emitEvent: false },
    );
    const { skillArea, ...others } = this.form.controls;
    for (const [field, control] of Object.entries<AbstractControl>(others)) {
      control.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.changed.emit({ [field]: control.value }));
    }
    skillArea.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const chosen = this.area()?.selected()[0];
      if (chosen) this.areas.learn(chosen);
      this.changed.emit({ skillArea: chosen ? toEntryName(chosen) : null });
    });
  }

  focus(field: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#item-${field || 'name'}`)?.focus();
  }

  private errorOf(field: string): ValidationErrors | null {
    const problem = this.problems().find((p) => p.field === field);
    return problem ? { api: { code: problem.code, args: problem.args } } : null;
  }

  /** What a template is given has no type. */
  protected textField(name: TextField): TextField {
    return name;
  }

  protected textControl(field: TextField, lang: 'ar' | 'en'): FormControl<string> {
    return this.form.controls[field].controls[lang];
  }
}
