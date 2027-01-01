import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  ReviewBadge,
  clearApiErrors,
  focusAfterRemoval,
  localName,
  refuseDefinition,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { DefinitionActions, DefinitionHistory } from '@shared/definitions-ui';
import { catchError, forkJoin, map, of } from 'rxjs';
import { RATING_MEANINGS } from '../configs/catalog-configs';
import { CatalogApi, RatingMeaning } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';
import { CATALOG_ABOVE } from '../ui/pages-above';

type MeaningForm = FormGroup<{ nameAr: FormControl<string>; nameEn: FormControl<string> }>;

/**
 * What the 0 to 10 ratings mean, as independence levels. The parts of the scale are fixed; a maintainer edits
 * their texts and marks them reviewed, everyone else reads them. No part is ever inactive.
 */
@Component({
  selector: 'app-rating-meanings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    FormField,
    LoadFailed,
    ReviewBadge,
    DefinitionHistory,
    MatButton,
    MatIcon,
    MatFormField,
    MatInput,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'catalog.ratingMeanings.title' | transloco"
      [subtitle]="'catalog.ratingMeanings.subtitle' | transloco"
      [above]="above"
    />
    @if (!canManage()) {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
    }
    @if (retry(); as again) {
      <app-load-failed (retry)="again()" />
    } @else if (!meanings().length) {
      <app-skeleton kind="form" />
    } @else if (canManage()) {
      <div class="alert alert-info">{{ 'catalog.ratingMeanings.note' | transloco }}</div>
      <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @for (e of errors(); track e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @for (m of meanings(); track m.id) {
          <fieldset [formGroupName]="m.id">
            <legend tabindex="-1" data-after-removal="title" [attr.data-removal-list]="m.id">
              <bdi dir="ltr" class="range">{{ range(m) }}</bdi>
              @if (!m.isReviewed) {
                <app-review-badge />
              }
            </legend>
            <div class="form-grid">
              <app-form-field
                [label]="'catalog.ratingMeanings.textAr' | transloco"
                [for]="m.id + '-nameAr'"
                [required]="true"
                [control]="form.controls[m.id].controls.nameAr"
              >
                <mat-form-field>
                  <input
                    matInput
                    [id]="m.id + '-nameAr'"
                    formControlName="nameAr"
                    dir="rtl"
                    lang="ar"
                  />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'catalog.ratingMeanings.textEn' | transloco"
                [for]="m.id + '-nameEn'"
                [required]="true"
                [control]="form.controls[m.id].controls.nameEn"
              >
                <mat-form-field>
                  <input
                    matInput
                    [id]="m.id + '-nameEn'"
                    formControlName="nameEn"
                    dir="ltr"
                    lang="en"
                  />
                </mat-form-field>
              </app-form-field>
            </div>
            <ng-container *ngTemplateOutlet="life; context: { $implicit: m }" />
          </fieldset>
        }
        <div class="form-actions">
          <button matButton="filled" type="submit" [appWaits]="waits()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <dl class="card">
        @for (m of meanings(); track m.id) {
          <dt>
            <bdi dir="ltr" class="range">{{ range(m) }}</bdi>
          </dt>
          <dd>
            <bdi>{{ m | localName }}</bdi>&ngsp;
            @if (!m.isReviewed) {
              <app-review-badge />
            }
            <ng-container *ngTemplateOutlet="life; context: { $implicit: m }" />
          </dd>
        }
      </dl>
    }

    <ng-template #life let-m>
      @if (canManage() && !m.isReviewed) {
        <button
          matButton="outlined"
          type="button"
          [attr.data-removes]="m.id"
          [appWaits]="waits()"
          (click)="markReviewed(m)"
          [attr.aria-label]="('definitions.actions.review' | transloco) + ' ' + range(m)"
        >
          <mat-icon svgIcon="verified" /> {{ 'definitions.actions.review' | transloco }}
        </button>
      }
      @if (canViewHistory()) {
        <button
          matButton
          type="button"
          [attr.aria-expanded]="historyOf() === m.id"
          (click)="historyOf.set(historyOf() === m.id ? null : m.id)"
          [attr.aria-label]="('audit.history' | transloco) + ' ' + range(m)"
        >
          {{ 'audit.history' | transloco }}
        </button>
        @if (historyOf() === m.id) {
          <app-definition-history
            class="history"
            [config]="config"
            [id]="m.id"
            [version]="m.version"
            (refused)="historyRefused.set(true)"
          />
        }
      }
    </ng-template>
  `,
  styles: `
    fieldset {
      margin: 0 0 24px;
      padding: 0;
      border: 0;
      min-inline-size: 0;
    }
    legend {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-block-end: 8px;
    }
    .range {
      font-size: 17px;
      line-height: 24px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    dl {
      display: grid;
      grid-template-columns: 5rem 1fr;
      gap: 12px 16px;
      align-items: center;
    }
    dd {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin: 0;
      min-inline-size: 0;
    }
    .history {
      display: block;
      inline-size: 100%;
      margin-block-start: 8px;
    }
  `,
})
export class RatingMeaningsPage implements HasUnsavedChanges {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly actions = inject(DefinitionActions);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  protected readonly above = [CATALOG_ABOVE];

  protected readonly config = RATING_MEANINGS;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.specialEducationManage));
  /** By the answer of the API: it asks for the permission in the whole organization, not in a branch. */
  protected readonly historyRefused = signal(false);
  protected readonly canViewHistory = computed(
    () => this.auth.hasPermission(P.auditView) && !this.historyRefused(),
  );
  protected readonly meanings = signal<RatingMeaning[]>([]);
  /** The texts of each meaning, by its id. */
  protected readonly form = new FormGroup<Record<string, MeaningForm>>({});
  protected readonly errors = signal<string[]>([]);
  private readonly saving = signal(false);
  private readonly reading = signal(false);
  /** Until the scale is read again, the page has the versions from before the last save. */
  protected readonly waits = computed(() => this.saving() || this.reading());
  /** The scale could not be read: how to read it again. */
  protected readonly retry = signal<(() => void) | null>(null);
  /** The meaning whose history is open. */
  protected readonly historyOf = signal<string | null>(null);

  constructor() {
    focusAfterRemoval(() => this.meanings());
    this.load();
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected range(m: RatingMeaning): string {
    return m.from === m.to ? `${m.from}` : `${m.from}–${m.to}`;
  }

  protected async markReviewed(m: RatingMeaning): Promise<void> {
    const code = localName(this.language.code(), m.nameAr, m.nameEn);
    if (await this.actions.review(this.config.type, { ...m, code, isActive: true })) {
      this.load({ keepTyped: true });
    }
  }

  protected save(): void {
    const form = this.form;
    clearApiErrors(form);
    form.markAllAsTouched();
    if (form.invalid || this.waits()) {
      return;
    }
    const text = (m: RatingMeaning) => {
      const { nameAr, nameEn } = form.controls[m.id].getRawValue();
      return { nameAr: nameAr.trim(), nameEn: nameEn.trim() };
    };
    const changed = this.meanings().filter(
      (m) => text(m).nameAr !== m.nameAr || text(m).nameEn !== m.nameEn,
    );
    this.errors.set([]);
    if (!changed.length) {
      form.markAsPristine();
      this.notifications.success('definitions.form.saved');
      return;
    }
    const api = this.definitions.for(this.config.type);
    this.saving.set(true);
    forkJoin(
      changed.map((m) =>
        api.update(m.id, text(m), m.version).pipe(
          map(() => null),
          catchError((error: ApiError) => of({ id: m.id, text: text(m), error })),
        ),
      ),
    ).subscribe((results) => {
      this.saving.set(false);
      const failures = results.filter((r) => r !== null);
      if (!failures.length) {
        this.notifications.success('definitions.form.saved');
      }
      // The saved texts have new versions. A refused text stays in its field with its message; after a conflict
      // the latest text is shown instead.
      this.load({
        then: () => {
          for (const { id, text: typed, error } of failures) {
            const group = form.controls[id];
            if (!group || error.code === 'common.concurrency_conflict') continue;
            group.setValue(typed);
            group.markAsDirty();
            const unmatched = refuseDefinition(group, error);
            this.errors.update((e) => [...new Set([...e, ...unmatched])]);
          }
        },
      });
    });
  }

  /** `keepTyped` leaves a text the user is editing in its field, unless someone else changed it meanwhile. */
  private load(options: { keepTyped?: boolean; then?: () => void } = {}): void {
    this.reading.set(true);
    this.api.ratingScale().subscribe({
      next: ({ meanings }) => {
        this.reading.set(false);
        this.retry.set(null);
        for (const m of meanings) {
          const group = this.form.controls[m.id];
          const shown = this.meanings().find((s) => s.id === m.id);
          const same = shown?.nameAr === m.nameAr && shown.nameEn === m.nameEn;
          if (!group) {
            this.form.addControl(m.id, meaningForm(m));
          } else if (!(options.keepTyped && group.dirty && same)) {
            group.reset({ nameAr: m.nameAr, nameEn: m.nameEn });
          }
        }
        this.meanings.set(meanings);
        options.then?.();
      },
      error: () => {
        this.reading.set(false);
        this.retry.set(() => this.load(options));
      },
    });
  }
}

const notBlank: ValidatorFn = (control) => (control.value?.trim() ? null : { required: true });

function meaningForm(m: RatingMeaning): MeaningForm {
  const text = (value: string) =>
    new FormControl(value, {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(200)],
    });
  return new FormGroup({ nameAr: text(m.nameAr), nameEn: text(m.nameEn) });
}
