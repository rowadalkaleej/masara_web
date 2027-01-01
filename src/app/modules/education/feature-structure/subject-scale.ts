import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import {
  FormField,
  PageHeader,
  apiErrorKey,
  focusAfterRemoval,
  inlineApiErrorKey,
  WaitsDirective,
  TextLangDirective,
  joinNames,
} from '@shared';
import { catchError, of, switchMap } from 'rxjs';
import { RESULT_LAYOUTS } from '../configs/education-configs';
import { EducationApi } from '../data-access/education.api';
import { GradeSubjectScale, ResultLayout } from '../data-access/models';
import { P } from '../data-access/permissions';
import { EDUCATION_ABOVE } from '../ui/pages-above';

type ComponentForm = FormGroup<{
  id: FormControl<string | null>;
  termSequence: FormControl<number>;
  nameAr: FormControl<string>;
  nameEn: FormControl<string>;
  maxMark: FormControl<number | null>;
}>;

/**
 * A grade subject's scale (students plan S15): maximum and pass marks, credit hours (layout A), weight (layout B),
 * the subject's own result layout (blank: the programme's, then the grade's, G4) and the term components whose
 * maximum marks add up to the subject's maximum. The scale is the same every year.
 */
@Component({
  selector: 'app-subject-scale',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'education.scale.title' | transloco"
      [subtitle]="subtitle()"
      [above]="above"
    ></app-page-header>

    @if (scale(); as s) {
      <form class="card" [formGroup]="form" (ngSubmit)="save(s)" novalidate>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'education.scale.maxMark' | transloco"
            for="scale-max"
            [required]="true"
            [control]="form.controls.maxMark"
          >
            <mat-form-field>
              <input
                matInput
                id="scale-max"
                type="number"
                min="1"
                formControlName="maxMark"
                dir="ltr"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.scale.passMark' | transloco"
            for="scale-pass"
            [required]="true"
            [control]="form.controls.passMark"
          >
            <mat-form-field>
              <input
                matInput
                id="scale-pass"
                type="number"
                min="0"
                formControlName="passMark"
                dir="ltr"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.scale.creditHours' | transloco"
            for="scale-credit"
            [hint]="'education.scale.creditHint' | transloco"
            [control]="form.controls.creditHours"
          >
            <mat-form-field>
              <input
                matInput
                id="scale-credit"
                type="number"
                min="0"
                formControlName="creditHours"
                dir="ltr"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.scale.weight' | transloco"
            for="scale-weight"
            [hint]="'education.scale.weightHint' | transloco"
            [control]="form.controls.weight"
          >
            <mat-form-field>
              <input
                matInput
                id="scale-weight"
                type="number"
                min="0"
                formControlName="weight"
                dir="ltr"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.resultLayout' | transloco"
            for="scale-layout"
            [hint]="
              'education.scale.layoutHint'
                | transloco
                  : { layout: ('education.resultLayouts.' + s.effectiveLayout | transloco) }
            "
            [control]="form.controls.resultLayout"
          >
            <mat-form-field>
              <mat-select
                id="scale-layout"
                formControlName="resultLayout"
                aria-labelledby="scale-layout-label"
              >
                <mat-option [value]="null">{{ 'education.scale.inherit' | transloco }}</mat-option>
                @for (l of layouts; track l) {
                  <mat-option [value]="l">{{
                    'education.resultLayouts.' + l | transloco
                  }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        </div>

        <h2 id="scale-components">{{ 'education.scale.components' | transloco }}</h2>
        <p class="muted">
          {{ 'education.scale.componentsHint' | transloco: { total: componentsTotal() } }}
        </p>
        <div class="grid-frame">
          <table class="components grid-table" aria-labelledby="scale-components">
            <thead>
              <tr>
                <th scope="col">{{ 'education.scale.term' | transloco }}</th>
                <th scope="col">{{ 'education.scale.nameAr' | transloco }}</th>
                <th scope="col">{{ 'education.scale.nameEn' | transloco }}</th>
                <th scope="col">{{ 'education.scale.componentMax' | transloco }}</th>
                <th scope="col">
                  <span class="sr-only">{{ 'common.actions' | transloco }}</span>
                </th>
              </tr>
            </thead>
            <tbody formArrayName="components">
              @for (c of form.controls.components.controls; track c; let i = $index) {
                <tr [formGroupName]="i">
                  <td>
                    <mat-form-field subscriptSizing="dynamic">
                      <input
                        matInput
                        type="number"
                        min="1"
                        max="6"
                        formControlName="termSequence"
                        dir="ltr"
                        [attr.aria-label]="('education.scale.term' | transloco) + ' · ' + (i + 1)"
                      />
                    </mat-form-field>
                  </td>
                  <td>
                    <mat-form-field subscriptSizing="dynamic">
                      <input
                        matInput
                        formControlName="nameAr"
                        dir="rtl"
                        lang="ar"
                        [attr.aria-label]="('education.scale.nameAr' | transloco) + ' · ' + (i + 1)"
                      />
                    </mat-form-field>
                  </td>
                  <td>
                    <mat-form-field subscriptSizing="dynamic">
                      <input
                        matInput
                        formControlName="nameEn"
                        dir="ltr"
                        lang="en"
                        [attr.aria-label]="('education.scale.nameEn' | transloco) + ' · ' + (i + 1)"
                      />
                    </mat-form-field>
                  </td>
                  <td>
                    <mat-form-field subscriptSizing="dynamic">
                      <input
                        matInput
                        type="number"
                        min="0"
                        formControlName="maxMark"
                        dir="ltr"
                        [attr.aria-label]="
                          ('education.scale.componentMax' | transloco) + ' · ' + (i + 1)
                        "
                      />
                    </mat-form-field>
                  </td>
                  <td>
                    @if (canManage()) {
                      <button
                        matIconButton
                        type="button"
                        data-removes
                        (click)="removeComponent(i)"
                        [attr.aria-label]="
                          ('education.scale.removeComponent' | transloco) + ' · ' + (i + 1)
                        "
                      >
                        <mat-icon svgIcon="delete" />
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="muted">
                    {{ 'education.scale.noComponents' | transloco }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (canManage()) {
          <div class="actions">
            <button matButton type="button" data-after-removal="add" (click)="addComponent()">
              <mat-icon svgIcon="add" />
              {{ 'education.scale.addComponent' | transloco }}
            </button>
            <span class="sp"></span>
            <button matButton="filled" type="submit" [appWaits]="saving()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        }
      </form>
    } @else if (failed()) {
      <p class="muted">{{ 'education.scale.notFound' | transloco }}</p>
    }
  `,
  styles: `
    h2 {
      margin: 24px 0 4px;
      font-size: 15px;
    }
    .components td {
      padding: 4px;
      vertical-align: top;
    }
    .components mat-form-field {
      inline-size: 100%;
      min-inline-size: 7rem;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-block-start: 12px;
    }
    .sp {
      flex: 1;
    }
  `,
})
export class SubjectScalePage {
  private readonly api = inject(EducationApi);
  private readonly notify = inject(NotificationService);
  private readonly language = inject(LanguageService);
  private readonly auth = inject(AuthService);

  /** The grade subject id, from the route. */
  readonly id = input.required<string>();
  protected readonly above = [
    EDUCATION_ABOVE,
    { labelKey: 'education.gradeSubjects.title', link: '/education/grade-subjects' },
  ];

  protected readonly layouts = RESULT_LAYOUTS;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.structureManage));
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly current = signal<GradeSubjectScale | null>(null);

  protected readonly form = new FormGroup({
    maxMark: new FormControl<number | null>(100, [Validators.required, Validators.min(1)]),
    passMark: new FormControl<number | null>(50, [Validators.required, Validators.min(0)]),
    creditHours: new FormControl<number | null>(null, [Validators.min(0)]),
    weight: new FormControl<number | null>(null, [Validators.min(0)]),
    resultLayout: new FormControl<ResultLayout | null>(null),
    components: new FormArray<ComponentForm>([]),
  });

  private readonly loaded = toSignal(
    toObservable(this.id).pipe(
      switchMap((id) =>
        this.api.gradeSubjectScale(id).pipe(
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly scale = computed(() => this.current() ?? this.loaded());

  private readonly componentValues = signal<(number | null)[]>([]);
  protected readonly componentsTotal = computed(() =>
    this.componentValues().reduce<number>((sum, v) => sum + (Number(v) || 0), 0),
  );

  protected readonly subtitle = computed(() => {
    const s = this.scale();
    if (!s) return '';
    return joinNames(
      [s.subjectCode, this.language.code() === 'ar' ? s.subjectNameAr : s.subjectNameEn],
      ' · ',
    );
  });

  constructor() {
    focusAfterRemoval(() => this.componentValues());
    effect(() => {
      const s = this.scale();
      if (s) untracked(() => this.show(s));
    });
    this.form.controls.components.valueChanges.subscribe((v) =>
      this.componentValues.set(v.map((c) => c.maxMark ?? null)),
    );
  }

  protected addComponent(): void {
    const n = this.form.controls.components.length;
    this.form.controls.components.push(this.component({ termSequence: n + 1 }));
  }

  protected removeComponent(i: number): void {
    this.form.controls.components.removeAt(i);
  }

  protected save(s: GradeSubjectScale): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.api
      .setGradeSubjectScale(
        s.gradeSubjectId,
        {
          maxMark: Number(v.maxMark),
          passMark: Number(v.passMark),
          creditHours:
            v.creditHours === null || `${v.creditHours}` === '' ? null : Number(v.creditHours),
          weight: v.weight === null || `${v.weight}` === '' ? null : Number(v.weight),
          resultLayout: v.resultLayout,
          components: v.components.map((c) => ({
            id: c.id,
            termSequence: Number(c.termSequence),
            nameAr: c.nameAr.trim(),
            nameEn: c.nameEn.trim(),
            maxMark: Number(c.maxMark),
          })),
        },
        s.version,
      )
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.current.set(saved);
          this.notify.success('education.scale.saved');
        },
        error: (e: ApiError) => {
          this.saving.set(false);
          const field = e.errors?.[0];
          this.error.set(field ? apiErrorKey(field.code) : inlineApiErrorKey(e));
        },
      });
  }

  private show(s: GradeSubjectScale): void {
    this.form.reset({
      maxMark: s.maxMark,
      passMark: s.passMark,
      creditHours: s.creditHours,
      weight: s.weight,
      resultLayout: s.resultLayout,
    });
    const array = this.form.controls.components;
    array.clear();
    for (const c of [...s.components].sort(
      (a, b) => a.termSequence - b.termSequence || a.sequence - b.sequence,
    )) {
      array.push(this.component(c));
    }
    if (!this.canManage()) this.form.disable();
    this.componentValues.set(array.getRawValue().map((c) => c.maxMark));
  }

  private component(
    c: Partial<{
      id: string;
      termSequence: number;
      nameAr: string;
      nameEn: string;
      maxMark: number;
    }>,
  ): ComponentForm {
    return new FormGroup({
      id: new FormControl<string | null>(c.id ?? null),
      termSequence: new FormControl(c.termSequence ?? 1, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(1), Validators.max(6)],
      }),
      nameAr: new FormControl(c.nameAr ?? '', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(100)],
      }),
      nameEn: new FormControl(c.nameEn ?? '', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(100)],
      }),
      maxMark: new FormControl<number | null>(c.maxMark ?? null, [
        Validators.required,
        Validators.min(0.01),
      ]),
    });
  }
}
