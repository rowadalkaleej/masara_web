import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiError } from '@core';
import { WaitsDirective, staysOpenWhile, TextLangDirective, Sentence } from '@shared';
import { map, startWith } from 'rxjs';
import { SettingRow, SettingValue, SettingsTarget } from '../data-access/models';
import { ConfigurationApi } from '../data-access/configuration.api';
import { inlineError } from './errors';
import { SettingValueText } from './setting-value';

export interface SettingEditorData {
  row: SettingRow;
  target: SettingsTarget;
}

/** The time zones the browser knows (IANA ids, as the API accepts them). */
export function timeZones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf;
  const zones = supported ? supported('timeZone') : [];
  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}

/**
 * Edit one setting at the screen's level (BR-CFG-006, BR-CFG-007). The editor follows the value type: a toggle,
 * a list of the allowed values, a number with its bounds, a searchable time zone, an email or text. When the
 * level has no value of its own the editor starts from the inherited one and says where it comes from. The
 * client checks mirror the server's; the server's answer is shown in the dialog. Closes with the saved row,
 * `null` when the setting changed meanwhile (reload it), or nothing when cancelled.
 */
@Component({
  selector: 'app-setting-editor-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    SettingValueText,
    MatButton,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatLabel,
    MatHint,
    MatError,
    MatInput,
    MatSelect,
    MatOption,
    MatSlideToggle,
    MatAutocomplete,
    MatAutocompleteTrigger,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h2 mat-dialog-title>{{ label }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'configuration.settings.' + row.key + '.description' | transloco }}</p>
      @if (!row.isOverridden && data.target.level !== 'global') {
        <p class="inherited" role="note">
          {{ 'configuration.editor.inheritedFrom' | transloco: { source: sourceLabel() } }}
          <strong
            ><app-setting-value
              [settingKey]="row.key"
              [type]="row.valueType"
              [value]="row.inheritedValue"
              [sensitive]="row.isSensitive"
          /></strong>
        </p>
      }
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">
          <app-sentence [key]="e.key" [params]="e.params" />
        </div>
      }

      @switch (kind) {
        @case ('boolean') {
          <mat-slide-toggle [formControl]="control" id="setting-value">{{
            label
          }}</mat-slide-toggle>
        }
        @case ('select') {
          <mat-form-field class="full">
            <mat-label>{{ 'configuration.editor.value' | transloco }}</mat-label>
            <mat-select [formControl]="control" id="setting-value">
              @if (!row.constraints.isRequired) {
                <mat-option [value]="null">{{
                  'configuration.values.none' | transloco
                }}</mat-option>
              }
              @for (option of row.constraints.allowedValues ?? []; track option) {
                <mat-option [value]="option"
                  ><app-setting-value
                    [settingKey]="row.key"
                    [type]="row.valueType"
                    [value]="option"
                /></mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
        @case ('timeZone') {
          <mat-form-field class="full">
            <mat-label>{{ 'configuration.editor.value' | transloco }}</mat-label>
            <input
              matInput
              id="setting-value"
              dir="ltr"
              autocomplete="off"
              [formControl]="control"
              [matAutocomplete]="zones"
            />
            <mat-autocomplete #zones="matAutocomplete">
              @for (zone of zoneOptions(); track zone) {
                <mat-option [value]="zone" dir="ltr">{{ zone }}</mat-option>
              }
            </mat-autocomplete>
            @if (control.hasError('timeZone')) {
              <mat-error>{{
                'configuration.errors.configuration.value.invalid_type' | transloco
              }}</mat-error>
            }
          </mat-form-field>
        }
        @default {
          <mat-form-field class="full">
            <mat-label>{{ 'configuration.editor.value' | transloco }}</mat-label>
            <input
              matInput
              id="setting-value"
              [type]="kind === 'number' ? 'number' : kind === 'email' ? 'email' : 'text'"
              [attr.min]="row.constraints.min"
              [attr.max]="row.constraints.max"
              [attr.maxlength]="row.constraints.maxLength"
              [attr.dir]="kind === 'text' ? null : 'ltr'"
              [formControl]="control"
            />
            @if (
              kind === 'number' && (row.constraints.min !== null || row.constraints.max !== null)
            ) {
              <mat-hint>{{
                'configuration.editor.range'
                  | transloco: { min: row.constraints.min ?? '—', max: row.constraints.max ?? '—' }
              }}</mat-hint>
            }
            @if (control.hasError('required')) {
              <mat-error>{{
                'configuration.errors.configuration.value.required' | transloco
              }}</mat-error>
            } @else if (control.hasError('min') || control.hasError('max')) {
              <mat-error>{{
                'configuration.errors.configuration.value.out_of_range'
                  | transloco: { min: row.constraints.min ?? '—', max: row.constraints.max ?? '—' }
              }}</mat-error>
            } @else if (control.hasError('integer')) {
              <mat-error>{{
                'configuration.errors.configuration.value.invalid_type' | transloco
              }}</mat-error>
            } @else if (control.hasError('email')) {
              <mat-error>{{
                'configuration.errors.configuration.value.invalid_type' | transloco
              }}</mat-error>
            } @else if (control.hasError('maxlength')) {
              <mat-error>{{
                'configuration.errors.configuration.value.too_long'
                  | transloco: { max: row.constraints.maxLength }
              }}</mat-error>
            }
          </mat-form-field>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton mat-dialog-close type="button" [appWaits]="saving()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button
        matButton="filled"
        type="button"
        [appWaits]="saving()"
        [notNow]="control.invalid && 'configuration.editor.correctFirst'"
        (click)="save()"
      >
        {{ 'common.save' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      min-width: min(28rem, calc(100vw - 80px));
    }
    .full {
      width: 100%;
    }
    .inherited {
      padding: 8px 12px;
      border-radius: var(--radius-sm);
      background: var(--color-surface-muted);
    }
  `,
})
export class SettingEditorDialog {
  private readonly api = inject(ConfigurationApi);
  private readonly ref = inject<MatDialogRef<SettingEditorDialog, SettingRow | null>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  protected readonly data = inject<SettingEditorData>(MAT_DIALOG_DATA);
  protected readonly row = this.data.row;

  protected readonly label = this.transloco.translate(
    `configuration.settings.${this.row.key}.label`,
  );
  protected readonly kind = editorKind(this.row);
  protected readonly control = new FormControl<SettingValue>(
    this.row.isOverridden || this.data.target.level === 'global'
      ? this.row.value
      : this.row.inheritedValue,
    validatorsFor(this.row, this.kind),
  );

  protected readonly saving = signal(false);
  protected readonly error = signal<{ key: string; params: Record<string, unknown> } | null>(null);

  private readonly zones = timeZones();
  private readonly typed = toSignal(
    this.control.valueChanges.pipe(
      startWith(this.control.value),
      map((v) => String(v ?? '')),
    ),
    { initialValue: '' },
  );
  protected readonly zoneOptions = computed(() => {
    const text = this.typed().toLowerCase();
    return this.zones.filter((z) => z.toLowerCase().includes(text)).slice(0, 50);
  });

  constructor() {
    staysOpenWhile(() => this.saving());
  }

  protected sourceLabel(): string {
    return this.transloco.translate(`configuration.source.${this.row.inheritedFrom}`);
  }

  protected save(): void {
    if (this.control.invalid) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api
      .set(this.row.key, this.data.target, toValue(this.control.value, this.kind), this.row.version)
      .subscribe({
        next: (saved) => this.ref.close(saved),
        error: (error: ApiError) => {
          this.saving.set(false);
          if (error.code === 'common.concurrency_conflict') {
            this.ref.close(null);
            return;
          }
          const inline = inlineError(error);
          if (inline && typeof inline.params['key'] === 'string') {
            inline.params['setting'] = this.transloco.translate(
              `configuration.settings.${inline.params['key']}.label`,
            );
          }
          this.error.set(inline);
        },
      });
  }
}

export type EditorKind = 'boolean' | 'select' | 'timeZone' | 'number' | 'email' | 'text';

export function editorKind(row: SettingRow): EditorKind {
  switch (row.valueType) {
    case 'boolean':
      return 'boolean';
    case 'enum':
    case 'language':
      return 'select';
    case 'timeZone':
      return 'timeZone';
    case 'integer':
    case 'decimal':
      return 'number';
    case 'email':
      return 'email';
    default:
      return 'text';
  }
}

function validatorsFor(row: SettingRow, kind: EditorKind): ValidatorFn[] {
  const c = row.constraints;
  const validators: ValidatorFn[] = [];
  if (c.isRequired && kind !== 'boolean') {
    validators.push(Validators.required);
  }
  if (kind === 'number') {
    if (c.min !== null) {
      validators.push(Validators.min(c.min));
    }
    if (c.max !== null) {
      validators.push(Validators.max(c.max));
    }
    if (row.valueType === 'integer') {
      validators.push(integer);
    }
  }
  if (kind === 'email') {
    validators.push(Validators.email);
  }
  if (c.maxLength !== null) {
    validators.push(Validators.maxLength(c.maxLength));
  }
  if (kind === 'timeZone') {
    const known = new Set(timeZones());
    validators.push((control: AbstractControl): ValidationErrors | null =>
      control.value && !known.has(String(control.value)) ? { timeZone: true } : null,
    );
  }
  return validators;
}

function integer(control: AbstractControl): ValidationErrors | null {
  const v = control.value;
  return v === null || v === '' || Number.isInteger(Number(v)) ? null : { integer: true };
}

/** The JSON value to send: numbers as numbers, empty optional text as null, text trimmed. */
export function toValue(value: SettingValue, kind: EditorKind): SettingValue {
  if (kind === 'number') {
    return value === null || value === '' ? null : Number(value);
  }
  if (kind === 'boolean') {
    return value === true;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value;
}
