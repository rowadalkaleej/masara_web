import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, focusAfterRemoval, TextLangDirective } from '@shared';

/** A sub-type of a medical diagnosis: a label only, with no cut-off value. */
export interface Subtype {
  code: string;
  nameAr: string;
  nameEn: string;
}

/** The API's limits. The messages (`catalog.errors.medical_diagnoses.*`) name the same numbers. */
export const SUBTYPES_MAX = 50;
export const SUBTYPE_NAME_MAX = 200;

/** The first problem in a list of sub-types with its row, or null when there is none. */
export function subtypesError(subtypes: readonly Subtype[]): { row: number; code: string } | null {
  if (subtypes.length > SUBTYPES_MAX) {
    return { row: SUBTYPES_MAX, code: 'catalog.errors.medical_diagnoses.subtypes_too_many' };
  }
  const codes = new Set<string>();
  for (let row = 0; row < subtypes.length; row++) {
    const s = subtypes[row];
    const code = s.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{1,30}$/.test(code) || !s.nameAr.trim() || !s.nameEn.trim()) {
      return { row, code: 'catalog.errors.medical_diagnoses.subtypes_invalid' };
    }
    if (Math.max(s.nameAr.trim().length, s.nameEn.trim().length) > SUBTYPE_NAME_MAX) {
      return { row, code: 'catalog.errors.medical_diagnoses.subtypes_name_too_long' };
    }
    if (codes.has(code)) {
      return { row, code: 'catalog.errors.medical_diagnoses.subtypes_duplicate' };
    }
    codes.add(code);
  }
  return null;
}

/** The row an error path points at (`attributes.subtypes[1].code` is row 1), or null. */
export function errorRow(path: string | undefined): number | null {
  const match = /\[(\d+)\]/.exec(path ?? '');
  return match ? Number(match[1]) : null;
}

/**
 * The sub-types of a medical diagnosis: code and both names per row, added, removed and moved up or down. The
 * control holds null when there are none, so the form leaves the attribute out. The form field around it shows
 * the message; the row at fault is marked here, for the client's checks and the API's alike.
 */
@Component({
  selector: 'app-subtypes-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIconButton, MatIcon],
  template: `
    @if (rows().length) {
      <div class="grid-frame">
        <table class="grid-table" [attr.aria-label]="'catalog.fields.subtypes' | transloco">
          <thead>
            <tr>
              <th>{{ 'definitions.fields.code' | transloco }}</th>
              <th>{{ 'definitions.fields.nameAr' | transloco }}</th>
              <th>{{ 'definitions.fields.nameEn' | transloco }}</th>
              <th>
                <span class="sr-only">{{ 'common.actions' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (s of rows(); track $index; let i = $index; let last = $last) {
              <tr [class.invalid]="invalidRow() === i">
                <td>
                  <input
                    [value]="s.code"
                    (input)="set(i, 'code', $any($event.target).value.toUpperCase())"
                    [attr.aria-label]="('definitions.fields.code' | transloco) + ' ' + (i + 1)"
                    [attr.aria-invalid]="invalidRow() === i"
                    dir="ltr"
                    class="code"
                    autocomplete="off"
                  />
                </td>
                <td>
                  <input
                    [value]="s.nameAr"
                    (input)="set(i, 'nameAr', $any($event.target).value)"
                    [attr.aria-label]="('definitions.fields.nameAr' | transloco) + ' ' + (i + 1)"
                    [attr.aria-invalid]="invalidRow() === i"
                    dir="rtl"
                    lang="ar"
                  />
                </td>
                <td>
                  <input
                    [value]="s.nameEn"
                    (input)="set(i, 'nameEn', $any($event.target).value)"
                    [attr.aria-label]="('definitions.fields.nameEn' | transloco) + ' ' + (i + 1)"
                    [attr.aria-invalid]="invalidRow() === i"
                    dir="ltr"
                    lang="en"
                  />
                </td>
                <td class="row-actions">
                  <button
                    matIconButton
                    type="button"
                    [disabled]="i === 0"
                    (click)="move(i, -1)"
                    [attr.aria-label]="('definitions.order.up' | transloco) + ' ' + (i + 1)"
                  >
                    <mat-icon svgIcon="arrow_upward" />
                  </button>
                  <button
                    matIconButton
                    type="button"
                    [disabled]="last"
                    (click)="move(i, 1)"
                    [attr.aria-label]="('definitions.order.down' | transloco) + ' ' + (i + 1)"
                  >
                    <mat-icon svgIcon="arrow_downward" />
                  </button>
                  <button
                    matIconButton
                    type="button"
                    data-removes
                    (click)="remove(i)"
                    [attr.aria-label]="('common.remove' | transloco) + ' ' + (i + 1)"
                  >
                    <mat-icon svgIcon="delete" />
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
    <button matButton type="button" class="add" data-after-removal="add" (click)="add()">
      <mat-icon svgIcon="add" /> {{ 'catalog.medicalDiagnoses.addSubtype' | transloco }}
    </button>
  `,
  styles: `
    table {
      min-inline-size: 36rem;
    }
    th,
    td {
      padding: 4px;
      text-align: start;
      font-size: 13px;
    }
    input {
      inline-size: 100%;
      box-sizing: border-box;
      padding: 4px 8px;
      border: 1px solid var(--color-border-strong);
      border-radius: 4px;
      font: inherit;
      line-height: calc(1.5em + 8px);
    }
    .invalid input {
      border-color: var(--color-danger);
    }
    .code {
      font-family: var(--font-mono, monospace);
    }
    .row-actions {
      white-space: nowrap;
      text-align: end;
    }
    .sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class SubtypesField implements OnInit {
  readonly control = input.required<AbstractControl>();
  /** Passed by the definition form to every custom field; unused here. */
  readonly field = input<unknown>();
  readonly form = input<unknown>();

  protected readonly rows = signal<Subtype[]>([]);
  protected readonly invalidRow = signal<number | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  /** What this editor last wrote, to tell its own changes from a value loaded by the form. */
  private written: Subtype[] | null = null;

  constructor() {
    focusAfterRemoval(() => this.rows());
  }

  ngOnInit(): void {
    const control = this.control();
    this.load(control.value);
    control.setValidators(() => {
      const error = subtypesError(this.rows());
      return error
        ? { api: { field: `attributes.subtypes[${error.row}]`, code: error.code } }
        : null;
    });
    control.updateValueAndValidity({ emitEvent: false });
    control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      if (value !== this.written) {
        this.load(value);
        control.updateValueAndValidity({ emitEvent: false });
      }
    });
    control.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.invalidRow.set(errorRow(control.errors?.['api']?.field)));
  }

  protected set(index: number, key: keyof Subtype, value: string): void {
    this.change(this.rows().map((s, i) => (i === index ? { ...s, [key]: value } : s)));
  }

  protected add(): void {
    this.change([...this.rows(), { code: '', nameAr: '', nameEn: '' }]);
  }

  protected remove(index: number): void {
    this.change(this.rows().filter((_, i) => i !== index));
  }

  protected move(index: number, delta: number): void {
    const next = [...this.rows()];
    const [row] = next.splice(index, 1);
    next.splice(index + delta, 0, row);
    this.change(next);
  }

  private load(value: unknown): void {
    this.written = Array.isArray(value) ? (value as Subtype[]) : null;
    this.rows.set((this.written ?? []).map((s) => ({ ...s })));
  }

  private change(rows: Subtype[]): void {
    this.rows.set(rows);
    this.written = rows.length
      ? rows.map((s) => ({
          code: s.code.trim().toUpperCase(),
          nameAr: s.nameAr.trim(),
          nameEn: s.nameEn.trim(),
        }))
      : null;
    const control = this.control();
    control.markAsDirty();
    control.setValue(this.written);
  }
}

/** A diagnosis's sub-types on its page. */
@Component({
  selector: 'app-subtypes-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocalNamePipe, TextLangDirective],
  template: `
    <ul>
      @for (s of value() ?? []; track s.code) {
        <li>
          <bdi dir="ltr" class="mono">{{ s.code }}</bdi> · <bdi>{{ s | localName }}</bdi>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      margin: 0;
      padding-inline-start: 1.25rem;
    }
  `,
})
export class SubtypesView {
  readonly value = input<Subtype[] | null>(null);
}
