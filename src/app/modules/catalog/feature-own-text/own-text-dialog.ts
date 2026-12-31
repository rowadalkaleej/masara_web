import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  HasUnsavedChanges,
  LocalNamePipe,
  applyDefinitionErrors,
  clearApiErrors,
  inlineApiErrorKey,
  WaitsDirective,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { CatalogApi, LocalizedText, OwnTextItem } from '../data-access/catalog.api';
import { MAX_LENGTH, OwnTextWording, PARTS } from './own-text-wording';

export interface OwnTextDialogData {
  item: OwnTextItem;
  /** Whether the wording is edited before it joins the catalog. */
  edit: boolean;
}

/** Like `Validators.required`, also for a text of spaces only, as the API checks it. */
const notBlank = (control: AbstractControl<string>): ValidationErrors | null =>
  control.value.trim() ? null : { required: true };

const pair = (text: LocalizedText, max: number) => {
  const control = (value: string | null | undefined) =>
    new FormControl(value ?? '', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(max)],
    });
  return new FormGroup({ ar: control(text.ar), en: control(text.en) });
};

/**
 * Adds an own text to the catalog, as it is or after an edit, under a goal of its skill item's domain. Closes with
 * true when the text no longer waits: it was added, or someone else decided first.
 */
@Component({
  selector: 'app-own-text-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    FormField,
    DefinitionPicker,
    OwnTextWording,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.edit ? 'catalog.ownText.editAndAdd' : 'catalog.ownText.addAsIs') | transloco }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @for (e of errors(); track e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p>
          <span class="muted">{{ 'catalog.skillItems.singular' | transloco }}:</span>
          {{ data.item.skillItem | localName }}
        </p>
        <app-form-field
          [label]="'catalog.goals.singular' | transloco"
          for="goalId"
          [required]="true"
          [control]="form.controls.goalId"
          [hint]="'catalog.ownText.goalHint' | transloco: { domain: domain | localName }"
        >
          <app-definition-picker
            inputId="goalId"
            formControlName="goalId"
            type="catalog.goal"
            [parentId]="domain.id"
            [label]="'catalog.goals.singular' | transloco"
          />
        </app-form-field>
        @if (data.edit) {
          <div class="alert alert-info note">{{ 'catalog.ownText.editNote' | transloco }}</div>
          <div class="form-grid" formGroupName="wording">
            @for (part of parts; track part) {
              @for (lang of languages; track lang) {
                <ng-container [formGroupName]="part">
                  <app-form-field
                    [label]="
                      ('catalog.fields.' + part | transloco) +
                      ' (' +
                      ('definitions.lang.' + lang | transloco) +
                      ')'
                    "
                    [for]="part + '-' + lang"
                    [required]="true"
                    [control]="form.controls.wording.controls[part].controls[lang]"
                  >
                    <mat-form-field>
                      <textarea
                        matInput
                        rows="2"
                        [id]="part + '-' + lang"
                        [formControlName]="lang"
                        [attr.lang]="lang"
                        [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                      ></textarea>
                    </mat-form-field>
                  </app-form-field>
                </ng-container>
              }
            }
          </div>
        } @else {
          <app-own-text-wording class="wording" [wording]="data.item.wording" />
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="saving()">
          {{ 'catalog.ownText.add' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    .note,
    .wording {
      margin-block-start: 16px;
    }
  `,
})
export class OwnTextDialog implements HasUnsavedChanges {
  private readonly api = inject(CatalogApi);
  private readonly notifications = inject(NotificationService);
  private readonly ref = inject<MatDialogRef<OwnTextDialog, boolean>>(MatDialogRef);
  protected readonly data = inject<OwnTextDialogData>(MAT_DIALOG_DATA);

  protected readonly domain = this.data.item.skillItem.domain;
  protected readonly parts = PARTS;
  protected readonly languages = ['ar', 'en'] as const;
  protected readonly saving = signal(false);
  protected readonly errors = signal<string[]>([]);

  protected readonly form = new FormGroup({
    goalId: new FormControl<string | null>(null, Validators.required),
    wording: new FormGroup({
      performance: pair(this.data.item.wording.performance, MAX_LENGTH.performance),
      condition: pair(this.data.item.wording.condition, MAX_LENGTH.condition),
      criterion: pair(this.data.item.wording.criterion, MAX_LENGTH.criterion),
    }),
  });

  constructor() {
    if (!this.data.edit) {
      // Without fields for the wording, what the API says about it is shown above the form.
      (this.form as FormGroup).removeControl('wording');
    }
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.hold());
  }

  /** The page behind it asks before it is left. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected submit(): void {
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const { goalId, wording } = this.form.getRawValue();
    const trimmed = ({ ar, en }: { ar: string; en: string }) => ({ ar: ar.trim(), en: en.trim() });
    this.busy(true);
    this.errors.set([]);
    this.api
      .decideOwnText(
        this.data.item.id,
        this.data.edit
          ? {
              decision: 'EditAndAdd',
              goalId: goalId!,
              wording: {
                performance: trimmed(wording.performance),
                condition: trimmed(wording.condition),
                criterion: trimmed(wording.criterion),
              },
            }
          : { decision: 'AddAsIs', goalId: goalId! },
      )
      .subscribe({
        next: () => {
          this.notifications.success('catalog.ownText.added');
          this.ref.close(true);
        },
        error: (error: ApiError) => {
          this.busy(false);
          const key = inlineApiErrorKey(error);
          if (error.code === 'validation.failed') {
            this.errors.set([...new Set(applyDefinitionErrors(this.form, error))]);
          } else if (error.status === 404 || error.status === 409) {
            if (key) this.notifications.error(key, error.args);
            this.ref.close(true);
          } else if (key) {
            this.errors.set([key]);
          }
        },
      });
  }

  private busy(saving: boolean): void {
    this.saving.set(saving);
    this.hold();
  }

  /**
   * Stays open while it is being saved, so that the list behind it learns of it. Once something was changed, only
   * Cancel closes it: a click beside it or the Escape key would lose the edit.
   */
  private hold(): void {
    this.ref.disableClose = this.saving() || this.form.dirty;
  }
}
