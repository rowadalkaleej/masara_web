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
import { MatInput } from '@angular/material/input';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  FormField,
  LocalNamePipe,
  PageHeader,
  Tag,
  applyDefinitionErrors,
  clearApiErrors,
  inlineApiErrorKey,
} from '@shared';
import { catchError, forkJoin, map, of } from 'rxjs';
import { CatalogApi, RatingMeaning } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';

type MeaningForm = FormGroup<{ nameAr: FormControl<string>; nameEn: FormControl<string> }>;

/**
 * What the 0 to 10 ratings mean, as independence levels. The parts of the scale are fixed; a maintainer edits
 * their texts, everyone else reads them.
 */
@Component({
  selector: 'app-rating-meanings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    FormField,
    Tag,
    MatButton,
    MatFormField,
    MatInput,
  ],
  template: `
    <app-page-header
      [title]="'catalog.ratingMeanings.title' | transloco"
      [subtitle]="'catalog.ratingMeanings.subtitle' | transloco"
    />
    @if (canManage()) {
      <div class="alert alert-info">{{ 'catalog.ratingMeanings.note' | transloco }}</div>
      <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @for (e of errors(); track e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @for (m of meanings(); track m.id) {
          <fieldset [formGroupName]="m.id">
            <legend>
              <bdi dir="ltr" class="range">{{ range(m) }}</bdi>
              @if (!m.isReviewed) {
                <app-tag tone="warning">{{ 'definitions.review.notReviewed' | transloco }}</app-tag>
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
          </fieldset>
        }
        <div class="form-actions">
          <button matButton="filled" type="submit" [disabled]="saving()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
      <dl class="card">
        @for (m of meanings(); track m.id) {
          <dt>
            <bdi dir="ltr" class="range">{{ range(m) }}</bdi>
          </dt>
          <dd>
            {{ m | localName }}
            @if (!m.isReviewed) {
              <app-tag tone="warning">{{ 'definitions.review.notReviewed' | transloco }}</app-tag>
            }
          </dd>
        }
      </dl>
    }
  `,
  styles: `
    fieldset {
      margin: 0 0 20px;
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
      font-size: 16px;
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
    }
  `,
})
export class RatingMeaningsPage {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  protected readonly canManage = computed(() => this.auth.hasPermission(P.specialEducationManage));
  protected readonly meanings = signal<RatingMeaning[]>([]);
  /** The texts of each meaning, by its id. */
  protected readonly form = new FormGroup<Record<string, MeaningForm>>({});
  protected readonly errors = signal<string[]>([]);
  protected readonly saving = signal(false);

  constructor() {
    this.load();
  }

  protected range(m: RatingMeaning): string {
    return m.from === m.to ? `${m.from}` : `${m.from}–${m.to}`;
  }

  protected save(): void {
    const form = this.form;
    clearApiErrors(form);
    form.markAllAsTouched();
    if (form.invalid || this.saving()) {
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
      this.notifications.success('definitions.form.saved');
      return;
    }
    const api = this.definitions.for('catalog.rating_meaning');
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
      this.load(() => {
        for (const { id, text: typed, error } of failures) {
          const group = form.controls[id];
          if (!group || error.code === 'common.concurrency_conflict') continue;
          group.setValue(typed);
          const inline = inlineApiErrorKey(error);
          const unmatched =
            error.code === 'validation.failed'
              ? applyDefinitionErrors(group, error)
              : inline
                ? [inline]
                : [];
          this.errors.update((e) => [...new Set([...e, ...unmatched])]);
        }
      });
    });
  }

  private load(then?: () => void): void {
    this.api.ratingScale().subscribe({
      next: ({ meanings }) => {
        for (const m of meanings) {
          const group = this.form.controls[m.id];
          if (group) {
            group.reset({ nameAr: m.nameAr, nameEn: m.nameEn });
          } else {
            this.form.addControl(m.id, meaningForm(m));
          }
        }
        this.meanings.set(meanings);
        then?.();
      },
      // The error interceptor has told the user.
      error: () => undefined,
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
