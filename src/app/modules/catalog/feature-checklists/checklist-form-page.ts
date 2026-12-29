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
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService } from '@core';
import {
  DefinitionApis,
  DefinitionScreenConfig,
  HasUnsavedChanges,
  LoadFailed,
  PageHeader,
  clearApiErrors,
  refuseDefinition,
} from '@shared';
import { ChecklistDetails, ChecklistInput } from '../data-access/checklists.api';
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
import { ChecklistFields, checklistForm, checklistInput, showChecklist } from './checklist-fields';
import { ChecklistItemsEditor } from './checklist-items-editor';

/** Creates or edits a checklist together with its items: everything is saved at once, or nothing is. */
@Component({
  selector: 'app-checklist-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    LoadFailed,
    ChecklistFields,
    ChecklistItemsEditor,
    MatButton,
    MatProgressBar,
  ],
  providers: [AcademicAreas],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header
      [title]="
        ((id() ? 'definitions.form.edit' : 'definitions.form.create') | transloco) +
        ' · ' +
        ('catalog.checklists.singular' | transloco)
      "
      [above]="[
        { labelKey: 'nav.catalog', link: '/catalog' },
        { labelKey: 'catalog.checklists.title', link: '/catalog/checklists' },
      ]"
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
            <app-checklist-fields [form]="form" [checklist]="checklist()" />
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
export class ChecklistFormPage implements OnInit, HasUnsavedChanges {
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
  /** The items as they were read. Any change makes another draft. */
  private before: Draft = [];
  protected readonly draft = signal(this.before);
  private saved = false;

  protected readonly form = checklistForm();
  protected readonly discipline = toSignal(
    this.form.controls.attributes.controls.discipline.valueChanges,
    { initialValue: null },
  );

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
    showChecklist(this.form, d);
    this.before = toDraft(d.sections);
    this.draft.set(this.before);
    this.checklist.set(d);
    this.checked.set(false);
    this.refused.set({ problems: [], draft: [] });
    this.formErrors.set([]);
    this.conflict.set(false);
    this.state.set('ready');
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return (
      this.state() === 'ready' && !this.saved && (this.form.dirty || this.draft() !== this.before)
    );
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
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
    const checklist = this.checklist();
    const body: ChecklistInput = {
      ...checklistInput(this.form, !checklist),
      items: toItems(draft, this.areas.needsSubject),
    };
    const api = this.apis.for(this.config().type);
    this.saving.set(true);
    this.conflict.set(false);
    (checklist ? api.update(checklist.id, body, checklist.version) : api.create(body))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.saved = true;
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
      this.formErrors.set(refuseDefinition(this.form, { ...error, errors: rest }));
      this.showFirst();
    } else {
      this.formErrors.set(refuseDefinition(this.form, error));
    }
  }
}
