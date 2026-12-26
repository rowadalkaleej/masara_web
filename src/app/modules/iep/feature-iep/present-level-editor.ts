import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, LocalNamePipe } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepPresentLevel, PRESENT_LEVEL_MAX } from '../data-access/models';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';

/** The four texts, each with where it stands on the present level. */
const TEXTS = [
  { key: 'strengthsAr', part: 'strengths', lang: 'ar' },
  { key: 'strengthsEn', part: 'strengths', lang: 'en' },
  { key: 'needsAr', part: 'needs', lang: 'ar' },
  { key: 'needsEn', part: 'needs', lang: 'en' },
] as const;

const text = () =>
  new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(PRESENT_LEVEL_MAX),
  });

/** The present level of one domain: the strengths and the needs, edited in both languages. */
@Component({
  selector: 'app-present-level-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LocalNamePipe,
    IepTextPipe,
    MatButton,
    MatFormField,
    MatInput,
  ],
  template: `
    @let l = level();
    <div class="title">
      <h3>{{ l.domain | localName }}</h3>
      @if (canEdit() && !editing()) {
        <button matButton="outlined" type="button" (click)="editing.set(true)">
          {{ 'iep.edit' | transloco }}
          <span class="cdk-visually-hidden">{{ l.domain | localName }}</span>
        </button>
      }
    </div>
    @if (canEdit() && editing()) {
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        <div class="form-grid">
          @for (t of texts; track t.key) {
            <app-form-field
              [label]="
                ('iep.presentLevel.' + t.part | transloco) +
                ' (' +
                ('definitions.lang.' + t.lang | transloco) +
                ')'
              "
              [for]="t.key + l.id"
              [control]="form.controls[t.key]"
            >
              <mat-form-field>
                <textarea
                  matInput
                  rows="5"
                  [id]="t.key + l.id"
                  [formControlName]="t.key"
                  [attr.lang]="t.lang"
                  dir="auto"
                ></textarea>
              </mat-form-field>
            </app-form-field>
          }
        </div>
        <div class="form-actions">
          <button matButton type="button" [disabled]="store.busy()" (click)="close()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" [disabled]="store.busy()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <dl class="fields">
        <dt>{{ 'iep.presentLevel.strengths' | transloco }}</dt>
        <dd class="text" dir="auto">{{ (l.strengths | iepText) || '—' }}</dd>
        <dt>{{ 'iep.presentLevel.needs' | transloco }}</dt>
        <dd class="text" dir="auto">{{ (l.needs | iepText) || '—' }}</dd>
      </dl>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      :host + :host {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
      .title {
        margin-block-end: 8px;
      }
      /* Arabic and English side by side. */
      .form-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      @media (max-width: 760px) {
        .form-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      h3 {
        margin: 0;
      }
    `,
  ],
})
export class PresentLevelEditor implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly level = input.required<IepPresentLevel>();
  readonly canEdit = input.required<boolean>();

  protected readonly texts = TEXTS;
  protected readonly editing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    strengthsAr: text(),
    strengthsEn: text(),
    needsAr: text(),
    needsEn: text(),
  });

  constructor() {
    effect(() => {
      const level = this.level();
      // What was typed and not saved stays; a text that somebody else changed meanwhile is the newest.
      untracked(() => this.fill(level, false));
    });
  }

  hasUnsavedChanges(): boolean {
    return (
      this.canEdit() &&
      TEXTS.some(
        ({ key, part, lang }) =>
          this.form.controls[key].dirty && this.typed(key) !== this.level()[part][lang],
      )
    );
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    if (!this.hasUnsavedChanges()) {
      this.close();
      return;
    }
    this.error.set(null);
    const texts = {
      strengths: { ar: this.typed('strengthsAr'), en: this.typed('strengthsEn') },
      needs: { ar: this.typed('needsAr'), en: this.typed('needsEn') },
    };
    this.store.save((iep) => this.api.changePresentLevel(iep, this.level().id, texts), {
      done: () => this.close(),
      refused: (key) => this.error.set(key),
    });
  }

  /** Shows the texts as they are saved. */
  protected close(): void {
    this.fill(this.level(), true);
    this.error.set(null);
    this.editing.set(false);
  }

  private fill(level: IepPresentLevel, all: boolean): void {
    for (const { key, part, lang } of TEXTS) {
      const control = this.form.controls[key];
      if (all || !control.dirty) control.reset(level[part][lang] ?? '');
    }
  }

  /** Null for none, as the API answers it. */
  private typed(key: (typeof TEXTS)[number]['key']): string | null {
    return this.form.controls[key].value.trim() || null;
  }
}
