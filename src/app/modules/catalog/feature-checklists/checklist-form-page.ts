import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService } from '@core';
import {
  DefinitionApis,
  DefinitionScreenConfig,
  FormField,
  LoadFailed,
  PageHeader,
  applyDefinitionErrors,
  clearApiErrors,
  inlineApiErrorKey,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import {
  ChecklistDetails,
  ChecklistInput,
  ChecklistMasteryRule,
} from '../data-access/checklists.api';
import { MasteryRuleField } from '../ui/objective-defaults';
import { AcademicAreas } from './academic-areas';
import {
  Draft,
  Problem,
  itemKeys,
  problemsOf,
  splitErrors,
  stillStanding,
  toDraft,
  toItems,
} from './checklist-draft';
import { ChecklistItemsEditor } from './checklist-items-editor';

/** Codes: 2–30 of A–Z, 0–9, "_" and "-", as every definition has. */
const CODE_PATTERN = /^[A-Z0-9_-]{2,30}$/;

const name = () =>
  new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(200)],
  });
const description = () =>
  new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) });

/** Creates or edits a checklist together with its items: everything is saved at once, or nothing is. */
@Component({
  selector: 'app-checklist-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    LoadFailed,
    DefinitionPicker,
    MasteryRuleField,
    ChecklistItemsEditor,
    MatButton,
    MatFormField,
    MatInput,
    MatProgressBar,
  ],
  providers: [AcademicAreas],
  template: `
    <app-page-header
      [title]="
        ((id() ? 'definitions.form.edit' : 'definitions.form.create') | transloco) +
        ' · ' +
        ('catalog.checklists.singular' | transloco)
      "
    />
    @switch (state()) {
      @case ('loading') {
        <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
      }
      @case ('failed') {
        <app-load-failed (retry)="load()" />
      }
      @default {
        @if (checklist(); as c) {
          <div
            class="version-note alert"
            [class]="c.currentVersionIsUsed ? 'alert-warning' : 'alert-info'"
          >
            {{
              (c.currentVersionIsUsed
                ? 'catalog.checklists.savesNewVersion'
                : 'catalog.checklists.savesInPlace'
              ) | transloco: { n: c.currentVersion, next: c.currentVersion + 1 }
            }}
          </div>
        }
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="card">
            <div class="form-grid">
              <app-form-field
                [label]="'definitions.fields.code' | transloco"
                for="code"
                [required]="true"
                [control]="form.controls.code"
                [hint]="
                  (id() ? 'definitions.form.codeFixed' : 'definitions.form.codeHint') | transloco
                "
              >
                <mat-form-field>
                  <input
                    matInput
                    id="code"
                    formControlName="code"
                    dir="ltr"
                    autocomplete="off"
                    (input)="upperCaseCode()"
                  />
                </mat-form-field>
              </app-form-field>
              <span></span>
              <app-form-field
                [label]="'definitions.fields.nameAr' | transloco"
                for="nameAr"
                [required]="true"
                [control]="form.controls.nameAr"
              >
                <mat-form-field>
                  <input matInput id="nameAr" formControlName="nameAr" dir="rtl" lang="ar" />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'definitions.fields.nameEn' | transloco"
                for="nameEn"
                [required]="true"
                [control]="form.controls.nameEn"
              >
                <mat-form-field>
                  <input matInput id="nameEn" formControlName="nameEn" dir="ltr" lang="en" />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'definitions.fields.descriptionAr' | transloco"
                for="descriptionAr"
                [control]="form.controls.descriptionAr"
              >
                <mat-form-field>
                  <textarea
                    matInput
                    id="descriptionAr"
                    formControlName="descriptionAr"
                    rows="2"
                    dir="rtl"
                    lang="ar"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'definitions.fields.descriptionEn' | transloco"
                for="descriptionEn"
                [control]="form.controls.descriptionEn"
              >
                <mat-form-field>
                  <textarea
                    matInput
                    id="descriptionEn"
                    formControlName="descriptionEn"
                    rows="2"
                    dir="ltr"
                    lang="en"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
              <ng-container formGroupName="attributes">
                <app-form-field
                  [label]="'catalog.fields.discipline' | transloco"
                  for="attr-discipline"
                  [required]="true"
                  [control]="attributes.discipline"
                  [hint]="
                    (checklist()?.currentVersionIsUsed
                      ? 'catalog.checklists.disciplineFixed'
                      : 'catalog.checklists.disciplineHint'
                    ) | transloco
                  "
                >
                  <app-definition-picker
                    inputId="attr-discipline"
                    formControlName="discipline"
                    type="catalog.discipline"
                    [label]="'catalog.fields.discipline' | transloco"
                  />
                </app-form-field>
                <app-form-field
                  [label]="'catalog.fields.masteryRule' | transloco"
                  for="attr-masteryRule"
                  [required]="true"
                  [control]="attributes.masteryRule"
                  [hint]="'catalog.checklists.masteryRuleHint' | transloco"
                >
                  <app-mastery-rule-field
                    [control]="attributes.masteryRule"
                    [percentRequired]="true"
                  />
                </app-form-field>
              </ng-container>
            </div>
          </div>

          <div class="card">
            <app-checklist-items-editor
              [(draft)]="draft"
              [problems]="problems()"
              [discipline]="discipline()"
            />
          </div>

          <div class="bar">
            @for (e of formErrors(); track e) {
              <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
            }
            @if (conflict()) {
              <div class="alert alert-danger" role="alert">
                {{ 'catalog.checklists.conflict' | transloco }}
                <button type="button" class="reload link-button" (click)="load()">
                  {{ 'catalog.checklists.reload' | transloco }}
                </button>
              </div>
            }
            <div class="actions">
              @if (problems().length) {
                <span class="to-fix" role="status">{{
                  'catalog.checklists.toFix' | transloco: { n: toFix() }
                }}</span>
                <button matButton type="button" class="show-first" (click)="showFirst()">
                  {{ 'catalog.checklists.showFirst' | transloco }}
                </button>
              }
              <span class="grow"></span>
              <a matButton [routerLink]="cancelLink()">{{ 'common.cancel' | transloco }}</a>
              <button matButton="filled" type="submit" [disabled]="saving()">
                {{ 'common.save' | transloco }}
              </button>
            </div>
          </div>
        </form>
      }
    }
  `,
  styles: `
    /* The items are a long list: what is wrong with them and the save stay in sight. */
    .bar {
      position: sticky;
      inset-block-end: 0;
      z-index: 2;
      margin-block-start: 16px;
      padding: 12px 16px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .grow {
      flex: 1;
    }
    .to-fix {
      font-weight: 600;
      color: var(--color-danger);
    }
  `,
})
export class ChecklistFormPage implements OnInit {
  private readonly apis = inject(DefinitionApis);
  private readonly areas = inject(AcademicAreas);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<DefinitionScreenConfig>();
  /** From the route; absent when creating. */
  readonly id = input<string>();

  protected readonly state = signal<'loading' | 'failed' | 'ready'>('loading');
  protected readonly saving = signal(false);
  protected readonly conflict = signal(false);
  protected readonly formErrors = signal<string[]>([]);
  /** As it was read; null for a new one. */
  protected readonly checklist = signal<ChecklistDetails | null>(null);
  protected readonly draft = signal<Draft>([]);

  protected readonly form = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(CODE_PATTERN)],
    }),
    nameAr: name(),
    nameEn: name(),
    descriptionAr: description(),
    descriptionEn: description(),
    attributes: new FormGroup({
      discipline: new FormControl<string | null>(null, Validators.required),
      masteryRule: new FormControl<ChecklistMasteryRule | null>(null, Validators.required),
    }),
  });
  protected readonly attributes = this.form.controls.attributes.controls;
  protected readonly discipline = toSignal(this.attributes.discipline.valueChanges, {
    initialValue: null,
  });

  /** Set by the first save, so that an item that is still being filled in is not at fault. */
  private readonly checked = signal(false);
  /** What the API refused, with the items as it saw them. */
  private readonly refused = signal<{ problems: Problem[]; draft: Draft }>({
    problems: [],
    draft: [],
  });
  protected readonly problems = computed(() => [
    ...(this.checked() ? problemsOf(this.draft(), this.areas.needsSubject) : []),
    ...stillStanding(this.refused().problems, this.refused().draft, this.draft()),
  ]);
  /** How many items and sections are at fault. */
  protected readonly toFix = computed(() => new Set(this.problems().map((p) => p.key)).size);
  private readonly editor = viewChild(ChecklistItemsEditor);

  protected readonly cancelLink = computed(() =>
    this.id() ? ['/catalog/checklists', this.id()] : ['/catalog/checklists'],
  );

  ngOnInit(): void {
    if (this.id()) {
      this.load();
    } else {
      this.state.set('ready');
    }
  }

  protected load(): void {
    this.state.set('loading');
    this.apis
      .for(this.config().type)
      .get(this.id()!)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.show(d as ChecklistDetails),
        error: () => this.state.set('failed'),
      });
  }

  private show(d: ChecklistDetails): void {
    this.form.reset({
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      descriptionAr: d.descriptionAr ?? '',
      descriptionEn: d.descriptionEn ?? '',
      attributes: d.attributes as {
        discipline: string;
        masteryRule: ChecklistMasteryRule;
      },
    });
    this.form.controls.code.disable();
    if (d.currentVersionIsUsed) this.attributes.discipline.disable();
    this.draft.set(toDraft(d.sections));
    this.checklist.set(d);
    this.checked.set(false);
    this.refused.set({ problems: [], draft: [] });
    this.formErrors.set([]);
    this.conflict.set(false);
    this.state.set('ready');
  }

  protected upperCaseCode(): void {
    const control = this.form.controls.code;
    const upper = control.value.toUpperCase();
    if (upper !== control.value) control.setValue(upper, { emitEvent: false });
  }

  protected showFirst(): void {
    const [first] = this.problems();
    if (first) this.editor()?.show(first);
  }

  protected save(): void {
    if (this.saving()) return;
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.checked.set(true);
    this.refused.set({ problems: [], draft: [] });
    this.formErrors.set(this.form.invalid ? ['validation.failed'] : []);
    if (this.form.invalid) return;
    if (this.problems().length) {
      this.showFirst();
      return;
    }

    const draft = this.draft();
    const v = this.form.getRawValue();
    const body: ChecklistInput = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      descriptionAr: v.descriptionAr.trim() || null,
      descriptionEn: v.descriptionEn.trim() || null,
      attributes: v.attributes,
      items: toItems(draft, this.areas.needsSubject),
    };
    const checklist = this.checklist();
    const api = this.apis.for(this.config().type);
    this.saving.set(true);
    this.conflict.set(false);
    (checklist
      ? api.update(checklist.id, body, checklist.version)
      : api.create({ ...body, code: v.code } as ChecklistInput)
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.notifications.success('definitions.form.saved');
          void this.router.navigate(['/catalog/checklists', saved.id]);
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          this.refuse(error, draft);
        },
      });
  }

  /** Nothing was saved. What was typed stays, whatever the reason. */
  private refuse(error: ApiError, sent: Draft): void {
    if (error.code === 'common.concurrency_conflict') {
      this.conflict.set(true);
    } else if (error.code === 'validation.failed') {
      const { problems, rest } = splitErrors(error.errors ?? [], itemKeys(sent));
      this.refused.set({ problems, draft: sent });
      this.formErrors.set([
        ...new Set(applyDefinitionErrors(this.form, { ...error, errors: rest })),
      ]);
      this.showFirst();
    } else if (inlineApiErrorKey(error)) {
      const field = /\.code_(taken|invalid)$/.test(error.code)
        ? 'code'
        : error.code.endsWith('.name_taken')
          ? 'nameAr'
          : '';
      this.formErrors.set(
        applyDefinitionErrors(this.form, { ...error, errors: [{ field, code: error.code }] }),
      );
    }
  }
}
