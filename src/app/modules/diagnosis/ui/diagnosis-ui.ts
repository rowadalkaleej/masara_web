import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  inject,
  input,
  model,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone, inlineApiErrorKey } from '@shared';
import { RatingLevel } from '../data-access/models';

/** Translation key of an API error, or null when the global handler already shows it. */
export function diagnosisErrorKey(error: { status: number; code: string }): string | null {
  if (!error.code.startsWith('diagnosis.')) return inlineApiErrorKey(error);
  // Diagnosis codes all have their own text (ar/en scope `diagnosis.errors`), engine-like or not.
  return `diagnosis.errors.${error.code.slice('diagnosis.'.length).replaceAll('.', '_')}`;
}

/** `{{ row | dxPair: 'heading' }}`: `headingNameAr` in Arabic, `headingNameEn` otherwise; `—` when empty. */
@Pipe({ name: 'dxPair', pure: false })
export class DxPairPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(value: object | null | undefined, prefix = ''): string {
    if (!value) return '—';
    const v = value as Record<string, string | null | undefined>;
    const ar = v[prefix ? `${prefix}NameAr` : 'nameAr'];
    const en = v[prefix ? `${prefix}NameEn` : 'nameEn'];
    return (this.language.code() === 'ar' ? ar || en : en || ar) || '—';
  }
}

/** Picks the text of the active language from an Ar/En pair of fields, e.g. `observableBehavior`. */
@Pipe({ name: 'dxText', pure: false })
export class DxTextPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(value: object | null | undefined, field: string): string {
    if (!value) return '';
    const v = value as Record<string, string | null | undefined>;
    const ar = v[`${field}Ar`];
    const en = v[`${field}En`];
    return (this.language.code() === 'ar' ? ar || en : en || ar) || '';
  }
}

const TONES: Record<string, TagTone> = {
  Suspected: 'warning',
  UnderAssessment: 'gold',
  Confirmed: 'success',
  RuledOut: 'neutral',
  NoLongerApplies: 'neutral',
  InProgress: 'warning',
  Submitted: 'primary',
  Approved: 'success',
  Cancelled: 'neutral',
  Open: 'neutral',
  Returned: 'danger',
  Active: 'success',
  Inactive: 'neutral',
};

/** A diagnosis, evaluation or section status as a coloured tag. */
@Component({
  selector: 'app-dx-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{ 'diagnosis.statuses.' + status() | transloco }}</app-tag>`,
})
export class DxStatusTag {
  readonly status = input.required<string>();
  protected readonly tone = computed(() => TONES[this.status()] ?? 'neutral');
}

/**
 * The 0–10 rating (revision 2, C3) as a row of numbered chips (one choice) with the meaning of the chosen number
 * shown under them; every chip also carries its meaning as its accessible name. Keyboard: a native radio group,
 * so arrows move between numbers. With `weakBelow`, a chosen number below the line is marked as a weak point.
 */
@Component({
  selector: 'app-rating-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <div class="chips" role="radiogroup" [attr.aria-label]="label()">
      @for (l of rating(); track l.value) {
        <label
          class="chip"
          [class.on]="value() === l.value"
          [class.weak]="value() === l.value && weakBelow() !== null && l.value < weakBelow()!"
          [title]="isAr() ? l.meaningAr : l.meaningEn"
        >
          <input
            type="radio"
            [name]="name()"
            [value]="l.value"
            [checked]="value() === l.value"
            [disabled]="disabled()"
            [attr.aria-label]="l.value + ' – ' + (isAr() ? l.meaningAr : l.meaningEn)"
            (change)="value.set(l.value)"
          />
          <span>{{ l.value }}</span>
        </label>
      }
    </div>
    @if (meaning(); as m) {
      <div class="meaning">
        {{ m }}
        @if (isWeak()) {
          <span class="weak-note">· {{ 'diagnosis.rating.weakPoint' | transloco }}</span>
        }
      </div>
    }
  `,
  styles: `
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-inline-size: 32px;
      min-block-size: 32px;
      padding-inline: 8px;
      border: 1px solid var(--color-border, #c8ced6);
      border-radius: 16px;
      cursor: pointer;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      background: #fff;
    }
    .chip input {
      position: absolute;
      opacity: 0;
      inset: 0;
      margin: 0;
      cursor: pointer;
    }
    .chip:focus-within {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
    .chip.on {
      background: var(--color-primary);
      border-color: var(--color-primary);
      color: #fff;
    }
    .chip.on.weak {
      background: var(--color-danger);
      border-color: var(--color-danger);
    }
    .chip:has(input:disabled) {
      cursor: default;
      opacity: 0.8;
    }
    .meaning {
      margin-block-start: 4px;
      font-size: 12px;
      color: var(--color-text-muted, #5b6573);
    }
    .weak-note {
      color: var(--color-danger);
    }
  `,
})
export class RatingPicker {
  private readonly language = inject(LanguageService);
  readonly rating = input.required<readonly RatingLevel[]>();
  readonly name = input.required<string>();
  readonly label = input('');
  readonly disabled = input(false);
  readonly weakBelow = input<number | null>(null);
  readonly value = model<number | null>(null);
  protected readonly isAr = computed(() => this.language.code() === 'ar');
  protected readonly meaning = computed(() => {
    const l = this.rating().find((r) => r.value === this.value());
    return l ? (this.isAr() ? l.meaningAr : l.meaningEn) : null;
  });
  protected readonly isWeak = computed(() => {
    const v = this.value();
    const line = this.weakBelow();
    return v !== null && line !== null && v < line;
  });
}

/** Average 0–10 and percent of a summary, e.g. "6.4 · 64%"; `—` when nothing was rated. */
export function scoreText(
  s: { average: number | null; percent: number | null } | null | undefined,
): string {
  if (!s || s.average === null) return '—';
  return `${s.average} · ${s.percent ?? Math.round(s.average * 10)}%`;
}

/** Saves a blob the API returned as a file the browser downloads. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Writes rows as a UTF-8 CSV (with BOM, so Excel shows Arabic) and downloads it. */
export function downloadCsv(
  fileName: string,
  header: string[],
  rows: (string | number | null)[][],
) {
  const cell = (v: string | number | null) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const text = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  saveBlob(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }), fileName);
}

export interface ReasonDialogData {
  titleKey: string;
  messageKey?: string;
  required: boolean;
  confirmKey?: string;
}

/** Asks for a reason (status change, return, cancel). Closes with the text, or undefined on cancel. */
@Component({
  selector: 'app-reason-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.titleKey | transloco }}</h2>
    <mat-dialog-content>
      @if (data.messageKey) {
        <p class="muted">{{ data.messageKey | transloco }}</p>
      }
      <label class="filter-label" for="dx-reason">
        {{ 'diagnosis.common.reason' | transloco }}{{ data.required ? ' *' : '' }}
      </label>
      <mat-form-field class="full">
        <textarea
          matInput
          id="dx-reason"
          rows="3"
          maxlength="1000"
          [(ngModel)]="text"
          [required]="data.required"
        ></textarea>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button
        matButton="filled"
        type="button"
        [disabled]="data.required && !text.trim()"
        (click)="ref.close(text.trim())"
      >
        {{ data.confirmKey ?? 'common.save' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .full {
      inline-size: 100%;
    }
  `,
})
export class ReasonDialog {
  protected readonly data = inject<ReasonDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<ReasonDialog, string>);
  protected text = '';
}

/** Pre-built `MatDialog` sizes. */
export const DIALOG = { width: '32rem', maxWidth: 'calc(100vw - 32px)' };
export const WIDE_DIALOG = { width: '60rem', maxWidth: 'calc(100vw - 32px)' };

/**
 * Styles of the module's plain tables (navy header, zebra rows, like the shared DataTable) and of small layout
 * helpers. Added to a component's `styles` where it renders a `table.dx`.
 */
export const DX_STYLES = `
  .dx-wrap {
    overflow-x: auto;
  }
  table.dx {
    inline-size: 100%;
    border-collapse: collapse;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  table.dx th {
    background: var(--color-primary);
    color: #fff;
    font-size: 13px;
    font-weight: 500;
    text-align: start;
    padding: 10px 12px;
    white-space: nowrap;
  }
  table.dx td {
    padding: 8px 12px;
    border-block-end: 1px solid #e1e6ec;
    vertical-align: middle;
  }
  table.dx tbody tr:nth-child(even) {
    background: var(--color-surface-muted);
  }
  table.dx .num {
    text-align: end;
  }
  table.dx .actions {
    text-align: end;
    white-space: nowrap;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .spacer {
    flex: 1 1 auto;
  }
  .full {
    inline-size: 100%;
  }
  .card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-block-end: 12px;
  }
  .card-head .card-title {
    margin: 0;
  }
`;
