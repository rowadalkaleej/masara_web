import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, focusAfterRemoval, TextLangDirective, WaitsDirective } from '@shared';

export interface ScaleLevel {
  value: number;
  code: string;
  nameAr: string;
  nameEn: string;
  meetsMastery: boolean;
}

/** Result states that are never scale levels (v2:BR-018). */
export const RESERVED_LEVEL_CODES = ['NOT_ASSESSED', 'NA'];

/** Client checks of a scale's levels, as the API makes them; null when valid. */
export function scaleLevelsError(levels: readonly ScaleLevel[]): string | null {
  if (levels.length < 2 || levels.length > 10)
    return 'catalog.errors.evaluation_scales.levels_invalid';
  const codes = new Set<string>();
  for (let i = 0; i < levels.length; i++) {
    const l = levels[i];
    const code = l.code.trim().toUpperCase();
    if (RESERVED_LEVEL_CODES.includes(code))
      return 'catalog.errors.evaluation_scales.reserved_level';
    if (
      !/^[A-Z0-9_-]{1,30}$/.test(code) ||
      codes.has(code) ||
      !l.nameAr.trim() ||
      !l.nameEn.trim()
    ) {
      return 'catalog.errors.evaluation_scales.levels_invalid';
    }
    codes.add(code);
    if (i > 0 && !(Number(l.value) > Number(levels[i - 1].value))) {
      return 'catalog.errors.evaluation_scales.levels_order';
    }
  }
  if (!levels.some((l) => l.meetsMastery))
    return 'catalog.errors.evaluation_scales.mastery_required';
  return null;
}

/**
 * The levels of an evaluation scale (FR-SEC-091…093): value, code, both names and "meets mastery" per row, with
 * the fixed "Not assessed" state shown above them. Values must increase; reserved codes are refused.
 */
@Component({
  selector: 'app-scale-levels-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIconButton, MatIcon, MatCheckbox, WaitsDirective],
  template: `
    <div class="grid-frame">
      <table class="grid-table" [attr.aria-label]="'catalog.fields.levels' | transloco">
        <thead>
          <tr>
            <th>{{ 'catalog.scales.value' | transloco }}</th>
            <th>{{ 'definitions.fields.code' | transloco }}</th>
            <th>{{ 'definitions.fields.nameAr' | transloco }}</th>
            <th>{{ 'definitions.fields.nameEn' | transloco }}</th>
            <th>{{ 'catalog.scales.meetsMastery' | transloco }}</th>
            <th>
              <span class="sr-only">{{ 'common.actions' | transloco }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr class="fixed">
            <td>—</td>
            <td><bdi dir="ltr">NOT_ASSESSED</bdi></td>
            <td colspan="2">{{ 'catalog.scales.notAssessed' | transloco }}</td>
            <td colspan="2" class="muted">{{ 'catalog.scales.fixedRow' | transloco }}</td>
          </tr>
          @for (l of levels(); track $index; let i = $index) {
            <tr>
              <td>
                <input
                  type="number"
                  [value]="l.value"
                  (input)="set(i, 'value', $any($event.target).valueAsNumber)"
                  [attr.aria-label]="('catalog.scales.value' | transloco) + ' ' + (i + 1)"
                  dir="ltr"
                />
              </td>
              <td>
                <input
                  [value]="l.code"
                  (input)="set(i, 'code', $any($event.target).value.toUpperCase())"
                  [attr.aria-label]="('definitions.fields.code' | transloco) + ' ' + (i + 1)"
                  dir="ltr"
                  class="code"
                />
              </td>
              <td>
                <input
                  [value]="l.nameAr"
                  (input)="set(i, 'nameAr', $any($event.target).value)"
                  [attr.aria-label]="('definitions.fields.nameAr' | transloco) + ' ' + (i + 1)"
                  dir="rtl"
                  lang="ar"
                />
              </td>
              <td>
                <input
                  [value]="l.nameEn"
                  (input)="set(i, 'nameEn', $any($event.target).value)"
                  [attr.aria-label]="('definitions.fields.nameEn' | transloco) + ' ' + (i + 1)"
                  dir="ltr"
                  lang="en"
                />
              </td>
              <td>
                <mat-checkbox
                  [checked]="l.meetsMastery"
                  (change)="set(i, 'meetsMastery', $event.checked)"
                  [aria-label]="('catalog.scales.meetsMastery' | transloco) + ' ' + (i + 1)"
                />
              </td>
              <td>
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
    <button
      matButton
      type="button"
      data-after-removal="add"
      (click)="add()"
      [appWaits]="false"
      [notNow]="levels().length >= 10 && 'catalog.scales.mostLevels'"
    >
      <mat-icon svgIcon="add" /> {{ 'catalog.scales.addLevel' | transloco }}
    </button>
    @if (error(); as e) {
      <div class="error" role="alert">{{ e | transloco }}</div>
    }
  `,
  styles: `
    table {
      min-inline-size: 40rem;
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
    input[type='number'] {
      inline-size: 5rem;
    }
    .code {
      font-family: var(--font-mono, monospace);
    }
    .fixed {
      background: var(--color-surface-muted);
    }
    .error {
      color: var(--color-danger);
      font-size: 12px;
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
export class ScaleLevelsField implements OnInit {
  readonly control = input.required<AbstractControl>();
  /** Passed by the definition form to every custom field; unused here. */
  readonly field = input<unknown>();
  readonly form = input<unknown>();

  private readonly destroyRef = inject(DestroyRef);
  protected readonly levels = signal<ScaleLevel[]>([]);
  protected readonly touched = signal(false);
  protected readonly error = computed(() =>
    this.touched() ? scaleLevelsError(this.levels()) : null,
  );

  constructor() {
    focusAfterRemoval(() => this.levels());
  }

  ngOnInit(): void {
    const control = this.control();
    const initial = Array.isArray(control.value) ? (control.value as ScaleLevel[]) : [];
    this.levels.set(
      initial.length
        ? initial.map((l) => ({ ...l }))
        : [
            { value: 0, code: '', nameAr: '', nameEn: '', meetsMastery: false },
            { value: 1, code: '', nameAr: '', nameEn: '', meetsMastery: true },
          ],
    );
    control.setValidators(() => {
      const e = scaleLevelsError(this.levels());
      return e ? { api: { field: 'levels', code: e } } : null;
    });
    // Also shows levels that the form puts on the control while the field stands.
    control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => {
      if (Array.isArray(v) && v !== this.current) {
        this.levels.set((v as ScaleLevel[]).map((l) => ({ ...l })));
      }
    });
    this.write(false);
  }

  private current: ScaleLevel[] = [];

  protected set<K extends keyof ScaleLevel>(index: number, key: K, value: ScaleLevel[K]): void {
    this.levels.update((ls) => ls.map((l, i) => (i === index ? { ...l, [key]: value } : l)));
    this.touched.set(true);
    this.write();
  }

  protected add(): void {
    const last = this.levels().at(-1);
    this.levels.update((ls) => [
      ...ls,
      { value: (last?.value ?? 0) + 1, code: '', nameAr: '', nameEn: '', meetsMastery: false },
    ]);
    this.write();
  }

  protected remove(index: number): void {
    this.levels.update((ls) => ls.filter((_, i) => i !== index));
    this.touched.set(true);
    this.write();
  }

  private write(isChange = true): void {
    this.current = this.levels().map((l) => ({
      ...l,
      code: l.code.trim().toUpperCase(),
      nameAr: l.nameAr.trim(),
      nameEn: l.nameEn.trim(),
    }));
    const control = this.control();
    control.setValue(this.current);
    if (isChange) control.markAsDirty();
    control.updateValueAndValidity({ emitEvent: false });
  }
}

/** A scale's levels on the details page and in revisions. */
@Component({
  selector: 'app-scale-levels-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, TextLangDirective],
  template: `
    <ol class="levels">
      @for (l of value() ?? []; track l.code) {
        <li>
          <strong dir="ltr">{{ l.value }}</strong> ·
          <span dir="ltr" class="mono">{{ l.code }}</span> · <bdi>{{ l | localName }}</bdi>&ngsp;
          @if (l.meetsMastery) {
            <span class="mastery">{{ 'catalog.scales.meetsMastery' | transloco }}</span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .levels {
      margin: 0;
      padding-inline-start: 1.25rem;
    }
    .mastery {
      color: var(--color-success);
      font-weight: 600;
      margin-inline-start: 8px;
    }
  `,
})
export class ScaleLevelsView {
  readonly value = input<ScaleLevel[] | null>(null);
}
