import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import { Classification, SYSTEMS } from '../data-access/models';
import { DX_STYLES } from '../ui/dx-ui';

/** A new, empty row. */
export function blankClassification(): Classification {
  return {
    id: null,
    code: null,
    system: 'ICD10',
    systemOther: null,
    standardCode: '',
    version: null,
    officialName: '',
    referenceUrl: null,
    notes: null,
  };
}

/** The first problem of the rows as a translation key, or null (same rules as the API's validator). */
export function classificationProblem(rows: readonly Classification[]): string | null {
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.standardCode.trim() || !r.officialName.trim())
      return 'diagnosis.classifications.missing';
    if (r.system === 'Other' && !r.systemOther?.trim())
      return 'diagnosis.classifications.otherMissing';
    if (r.referenceUrl?.trim() && !/^https:\/\/\S+$/i.test(r.referenceUrl.trim()))
      return 'diagnosis.classifications.urlInvalid';
    const key = `${r.system}|${r.system === 'Other' ? r.systemOther?.trim().toLowerCase() : ''}|${r.standardCode.trim().toLowerCase()}`;
    if (seen.has(key)) return 'diagnosis.classifications.duplicate';
    seen.add(key);
  }
  return null;
}

/** Moves a row up (-1) or down (+1); returns a new array. */
export function moveRow<T>(rows: readonly T[], index: number, delta: number): T[] {
  const next = [...rows];
  const j = index + delta;
  if (j < 0 || j >= next.length) return next;
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

/**
 * The clinical classifications of a diagnosis (D2, O6): system, standard code from the reference, version,
 * official name, reference link and notes. The system code is made by the server and shown read-only.
 */
@Component({
  selector: 'app-dx-classifications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
  ],
  template: `
    <div class="dx-wrap">
      <table class="dx">
        <thead>
          <tr>
            <th scope="col">{{ 'diagnosis.classifications.code' | transloco }}</th>
            <th scope="col">{{ 'diagnosis.classifications.system' | transloco }}</th>
            <th scope="col">{{ 'diagnosis.classifications.standardCode' | transloco }}</th>
            <th scope="col">{{ 'diagnosis.classifications.version' | transloco }}</th>
            <th scope="col">{{ 'diagnosis.classifications.officialName' | transloco }}</th>
            <th scope="col">{{ 'diagnosis.classifications.referenceUrl' | transloco }}</th>
            <th scope="col">{{ 'diagnosis.classifications.notes' | transloco }}</th>
            @if (!readonly()) {
              <th scope="col" class="actions">
                <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track $index; let i = $index) {
            <tr>
              <td dir="ltr" class="mono">{{ r.code ?? '—' }}</td>
              @if (readonly()) {
                <td>
                  {{ 'diagnosis.systems.' + r.system | transloco }}
                  @if (r.system === 'Other') {
                    ({{ r.systemOther }})
                  }
                </td>
                <td dir="ltr" class="mono">{{ r.standardCode }}</td>
                <td dir="ltr">{{ r.version ?? '—' }}</td>
                <td dir="ltr">{{ r.officialName }}</td>
                <td>
                  @if (r.referenceUrl) {
                    <a
                      [href]="r.referenceUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      >{{ 'diagnosis.classifications.open' | transloco }}</a
                    >
                  } @else {
                    —
                  }
                </td>
                <td>{{ r.notes ?? '—' }}</td>
              } @else {
                <td>
                  <mat-form-field class="narrow">
                    <mat-select
                      [ngModel]="r.system"
                      (ngModelChange)="set(i, { system: $event })"
                      [aria-label]="'diagnosis.classifications.system' | transloco"
                    >
                      @for (s of systems; track s) {
                        <mat-option [value]="s">{{
                          'diagnosis.systems.' + s | transloco
                        }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  @if (r.system === 'Other') {
                    <mat-form-field class="narrow">
                      <input
                        matInput
                        dir="ltr"
                        maxlength="50"
                        [ngModel]="r.systemOther"
                        (ngModelChange)="set(i, { systemOther: $event })"
                        [attr.aria-label]="'diagnosis.classifications.systemOther' | transloco"
                        [placeholder]="'diagnosis.classifications.systemOther' | transloco"
                      />
                    </mat-form-field>
                  }
                </td>
                <td>
                  <mat-form-field class="narrow">
                    <input
                      matInput
                      dir="ltr"
                      maxlength="30"
                      [ngModel]="r.standardCode"
                      (ngModelChange)="set(i, { standardCode: $event })"
                      [attr.aria-label]="'diagnosis.classifications.standardCode' | transloco"
                    />
                  </mat-form-field>
                </td>
                <td>
                  <mat-form-field class="narrow">
                    <input
                      matInput
                      dir="ltr"
                      maxlength="30"
                      [ngModel]="r.version"
                      (ngModelChange)="set(i, { version: $event || null })"
                      [attr.aria-label]="'diagnosis.classifications.version' | transloco"
                    />
                  </mat-form-field>
                </td>
                <td>
                  <mat-form-field>
                    <input
                      matInput
                      dir="ltr"
                      maxlength="300"
                      [ngModel]="r.officialName"
                      (ngModelChange)="set(i, { officialName: $event })"
                      [attr.aria-label]="'diagnosis.classifications.officialName' | transloco"
                    />
                  </mat-form-field>
                </td>
                <td>
                  <mat-form-field>
                    <input
                      matInput
                      dir="ltr"
                      type="url"
                      maxlength="500"
                      placeholder="https://"
                      [ngModel]="r.referenceUrl"
                      (ngModelChange)="set(i, { referenceUrl: $event || null })"
                      [attr.aria-label]="'diagnosis.classifications.referenceUrl' | transloco"
                    />
                  </mat-form-field>
                </td>
                <td>
                  <mat-form-field>
                    <input
                      matInput
                      maxlength="1000"
                      [ngModel]="r.notes"
                      (ngModelChange)="set(i, { notes: $event || null })"
                      [attr.aria-label]="'diagnosis.classifications.notes' | transloco"
                    />
                  </mat-form-field>
                </td>
                <td class="actions">
                  <button
                    matIconButton
                    type="button"
                    [disabled]="i === 0"
                    (click)="rows.set(move(rows(), i, -1))"
                    [attr.aria-label]="'diagnosis.common.moveUp' | transloco"
                    [matTooltip]="'diagnosis.common.moveUp' | transloco"
                  >
                    <mat-icon svgIcon="arrow_upward" />
                  </button>
                  <button
                    matIconButton
                    type="button"
                    [disabled]="i === rows().length - 1"
                    (click)="rows.set(move(rows(), i, 1))"
                    [attr.aria-label]="'diagnosis.common.moveDown' | transloco"
                    [matTooltip]="'diagnosis.common.moveDown' | transloco"
                  >
                    <mat-icon svgIcon="arrow_downward" />
                  </button>
                  <button
                    matIconButton
                    type="button"
                    (click)="remove(i)"
                    [attr.aria-label]="'common.remove' | transloco"
                    [matTooltip]="'common.remove' | transloco"
                  >
                    <mat-icon svgIcon="delete" />
                  </button>
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="readonly() ? 7 : 8" class="muted">
                {{ 'diagnosis.classifications.empty' | transloco }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (!readonly()) {
      <button matButton type="button" class="add" (click)="add()">
        <mat-icon svgIcon="add" /> {{ 'diagnosis.classifications.add' | transloco }}
      </button>
      <p class="muted">{{ 'diagnosis.classifications.codeHint' | transloco }}</p>
    }
  `,
  styles: [
    DX_STYLES,
    `
      .narrow {
        inline-size: 8rem;
      }
      .add {
        margin-block-start: 8px;
      }
      .muted {
        color: var(--color-text-muted);
      }
    `,
  ],
})
export class ClassificationsTable {
  readonly rows = model.required<Classification[]>();
  readonly readonly = input(false);
  protected readonly systems = SYSTEMS;
  protected readonly move = moveRow;

  protected set(i: number, change: Partial<Classification>): void {
    this.rows.update((rows) => rows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  }

  protected add(): void {
    this.rows.update((rows) => [...rows, blankClassification()]);
  }

  protected remove(i: number): void {
    this.rows.update((rows) => rows.filter((_, j) => j !== i));
  }
}
