import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FieldValue, ReportFieldDto, SIDES } from '../data-access/models';

/** The sides a field is entered for: Right and Left for a per-ear or per-eye field, else one unnamed side. */
export function sidesOf(field: Pick<ReportFieldDto, 'perSide'>): (string | null)[] {
  return field.perSide ? [...SIDES] : [null];
}

/** Finds (or adds) the value of a field and side in a list of values. */
export function valueOf(values: FieldValue[], fieldId: string, side: string | null): FieldValue {
  let v = values.find((x) => x.fieldId === fieldId && (x.side ?? null) === side);
  if (!v) {
    v = { fieldId, side };
    values.push(v);
  }
  return v;
}

/** Drops values with nothing entered, so a cleared field is not sent as an empty value. */
export function filledValues(values: FieldValue[]): FieldValue[] {
  return values.filter(
    (v) =>
      (v.number !== null && v.number !== undefined) ||
      !!v.text?.trim() ||
      !!v.date ||
      (v.bool !== null && v.bool !== undefined) ||
      !!v.optionIds?.length,
  );
}

/**
 * The diagnosis-specific report fields of a diagnosis as a form (R5): one input per kind (number with unit and
 * range, choice, multi-choice, text, date, yes/no), with Right and Left columns for per-ear or per-eye fields. Used
 * in the diagnosis editor's preview and in the student diagnosis stepper.
 */
@Component({
  selector: 'app-report-fields',
  // Default on purpose: the diagnosis editor edits the fields in place, so the input keeps its reference and the
  // preview must follow every change of its parent.
  // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [
    FormsModule,
    TranslocoPipe,
    MatFormField,
    MatSuffix,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
  ],
  template: `
    <div class="fields">
      @for (f of active(); track $index) {
        <fieldset class="field">
          <legend>
            {{ isAr() ? f.nameAr : f.nameEn }}{{ f.required ? ' *' : '' }}
            @if (
              f.kind === 'Number' &&
              ((f.min !== null && f.min !== undefined) || (f.max !== null && f.max !== undefined))
            ) {
              <span class="muted" dir="ltr">({{ f.min ?? '…' }}–{{ f.max ?? '…' }})</span>
            }
          </legend>
          <div class="sides">
            @for (side of sides(f); track side) {
              @let v = value(f, side);
              @let id = prefix() + '-' + f.code + '-' + (side ?? 'x');
              <div class="side">
                @if (side) {
                  <label class="filter-label" [attr.for]="id">{{
                    'diagnosis.sides.' + side | transloco
                  }}</label>
                }
                @switch (f.kind) {
                  @case ('Number') {
                    <mat-form-field>
                      <input
                        matInput
                        type="number"
                        [id]="id"
                        dir="ltr"
                        [attr.aria-label]="label(f, side)"
                        [min]="f.min ?? null"
                        [max]="f.max ?? null"
                        [disabled]="disabled()"
                        [(ngModel)]="v.number"
                        (ngModelChange)="touch()"
                      />
                      @if (f.unit) {
                        <span matSuffix class="unit">{{ f.unit }}</span>
                      }
                    </mat-form-field>
                  }
                  @case ('Text') {
                    <mat-form-field>
                      <input
                        matInput
                        [id]="id"
                        maxlength="500"
                        [attr.aria-label]="label(f, side)"
                        [disabled]="disabled()"
                        [(ngModel)]="v.text"
                        (ngModelChange)="touch()"
                      />
                    </mat-form-field>
                  }
                  @case ('Date') {
                    <mat-form-field>
                      <input
                        matInput
                        type="date"
                        [id]="id"
                        [attr.aria-label]="label(f, side)"
                        [disabled]="disabled()"
                        [(ngModel)]="v.date"
                        (ngModelChange)="touch()"
                      />
                    </mat-form-field>
                  }
                  @case ('YesNo') {
                    <mat-form-field>
                      <mat-select
                        [id]="id"
                        [aria-label]="label(f, side)"
                        [disabled]="disabled()"
                        [(ngModel)]="v.bool"
                        (ngModelChange)="touch()"
                      >
                        <mat-option [value]="null">—</mat-option>
                        <mat-option [value]="true">{{
                          'diagnosis.common.yes' | transloco
                        }}</mat-option>
                        <mat-option [value]="false">{{
                          'diagnosis.common.no' | transloco
                        }}</mat-option>
                      </mat-select>
                    </mat-form-field>
                  }
                  @case ('Choice') {
                    <mat-form-field>
                      <mat-select
                        [id]="id"
                        [aria-label]="label(f, side)"
                        [disabled]="disabled()"
                        [ngModel]="v.optionIds?.[0] ?? null"
                        (ngModelChange)="v.optionIds = $event ? [$event] : []; touch()"
                      >
                        <mat-option [value]="null">—</mat-option>
                        @for (o of options(f); track o.code) {
                          <mat-option [value]="o.id ?? o.code">{{
                            isAr() ? o.nameAr : o.nameEn
                          }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  }
                  @case ('MultiChoice') {
                    <div class="checks" role="group" [attr.aria-label]="label(f, side)">
                      @for (o of options(f); track o.code) {
                        <mat-checkbox
                          [disabled]="disabled()"
                          [checked]="!!v.optionIds?.includes(o.id ?? o.code)"
                          (change)="toggle(v, o.id ?? o.code, $event.checked)"
                        >
                          {{ isAr() ? o.nameAr : o.nameEn }}
                        </mat-checkbox>
                      }
                    </div>
                  }
                }
              </div>
            }
          </div>
        </fieldset>
      } @empty {
        <p class="muted">{{ 'diagnosis.fields.noReportFields' | transloco }}</p>
      }
    </div>
  `,
  styles: `
    .fields {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
      gap: 12px 20px;
    }
    .field {
      border: 0;
      margin: 0;
      padding: 0;
      min-inline-size: 0;
    }
    legend {
      font-weight: 500;
      margin-block-end: 4px;
      padding: 0;
    }
    .sides {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
      gap: 8px;
    }
    .side mat-form-field {
      inline-size: 100%;
    }
    .checks {
      display: flex;
      flex-direction: column;
    }
    .unit {
      padding-inline: 8px;
      color: var(--color-text-muted);
    }
  `,
})
export class ReportFields {
  private readonly language = inject(LanguageService);
  readonly fields = input.required<readonly ReportFieldDto[]>();
  /** The values entered; edited in place and emitted again on each change. */
  readonly values = model<FieldValue[]>([]);
  readonly disabled = input(false);
  /** Prefix of the inputs' ids (several forms may be on one page). */
  readonly prefix = input('rf');

  protected readonly isAr = computed(() => this.language.code() === 'ar');
  protected active(): ReportFieldDto[] {
    return this.fields().filter((f) => f.isActive);
  }
  protected readonly sides = sidesOf;

  protected value(f: ReportFieldDto, side: string | null): FieldValue {
    return valueOf(this.values(), f.id ?? f.code, side);
  }

  protected options(f: ReportFieldDto) {
    return (f.options ?? []).filter((o) => o.isActive);
  }

  protected label(f: ReportFieldDto, side: string | null): string {
    const name = this.isAr() ? f.nameAr : f.nameEn;
    return side ? `${name} (${side})` : name;
  }

  protected toggle(v: FieldValue, id: string, on: boolean): void {
    const ids = new Set(v.optionIds ?? []);
    if (on) ids.add(id);
    else ids.delete(id);
    v.optionIds = [...ids];
    this.touch();
  }

  protected touch(): void {
    this.values.set([...this.values()]);
  }
}
