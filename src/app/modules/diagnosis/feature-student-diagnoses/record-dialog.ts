import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatStep, MatStepper, MatStepperNext, MatStepperPrevious } from '@angular/material/stepper';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe } from '@shared';
import { catchError, debounceTime, of, switchMap } from 'rxjs';
import {
  DiagnosisDetails,
  DiagnosisLookupItem,
  FieldValue,
  LevelDto,
  NamedItem,
  SIDES,
  SOURCE_TYPES,
  SeverityScaleDto,
  SeverityValue,
  StudentDiagnosis,
  StudentDiagnosisInput,
  TestResult,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DX_STYLES, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { ReportFields, filledValues } from '../ui/report-fields';

export interface RecordDialogData {
  studentId: string;
  record: StudentDiagnosis | null;
  /** The caller may record a suspected diagnosis only (DX20): no report details. */
  suggestOnly: boolean;
  /** Diagnoses the student already has open, which cannot be recorded twice. */
  taken: string[];
}

/** Finds (or adds) the severity chosen on a scale and side. */
export function severityOf(list: SeverityValue[], scaleId: string, side: string | null) {
  return list.find((s) => s.scaleId === scaleId && (s.side ?? null) === side);
}

/**
 * Records or edits a student diagnosis (W4) as a stepper: the diagnosis, the report's common fields, the
 * diagnosis-specific values (sub-types, severity, report fields with right and left columns), and the test results.
 * Files are attached on the saved record.
 */
@Component({
  selector: 'app-dx-record-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    ReportFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatStepper,
    MatStep,
    MatStepperNext,
    MatStepperPrevious,
    MatFormField,
    MatPrefix,
    MatInput,
    MatHint,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
    MatIconButton,
    MatIcon,
  ],
  templateUrl: './record-dialog.html',
  styles: [
    DX_STYLES,
    `
      .picks {
        list-style: none;
        margin: 0;
        padding: 0;
        max-block-size: 18rem;
        overflow-y: auto;
      }
      .picks li button {
        inline-size: 100%;
        text-align: start;
        padding: 8px 12px;
        background: none;
        border: 0;
        border-block-end: 1px solid var(--color-border);
        font: inherit;
        cursor: pointer;
      }
      .picks li button:hover,
      .picks li button[aria-pressed='true'] {
        background: var(--color-surface-muted);
      }
      .picks li button[aria-pressed='true'] {
        font-weight: 700;
      }
      .picks li button:disabled {
        cursor: default;
        color: var(--color-text-muted);
      }
      h4 {
        margin: 16px 0 8px;
      }
      table.dx td mat-form-field {
        inline-size: 100%;
      }
    `,
  ],
})
export class RecordDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly language = inject(LanguageService);
  private readonly ref = inject(MatDialogRef<RecordDialog, boolean>);
  protected readonly data = inject<RecordDialogData>(MAT_DIALOG_DATA);

  protected readonly sourceTypes = SOURCE_TYPES;
  protected readonly sides = SIDES;
  protected readonly isAr = computed(() => this.language.code() === 'ar');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly diagnosis = signal<DiagnosisDetails | null>(null);
  protected status: 'Suspected' | 'UnderAssessment' = 'Suspected';
  protected model: StudentDiagnosisInput = this.data.record?.details
    ? structuredClone(this.data.record.details)
    : { diagnosisId: this.data.record?.diagnosisId ?? '' };
  protected values: FieldValue[] = this.model.values ?? [];
  protected readonly results = toSignal(
    toObservable(this.search).pipe(
      debounceTime(250),
      switchMap((s) => this.api.lookup(s.trim()).pipe(catchError(() => of([])))),
    ),
    { initialValue: [] as DiagnosisLookupItem[] },
  );
  protected readonly instruments = toSignal(
    this.api.instruments().pipe(catchError(() => of([] as NamedItem[]))),
    { initialValue: [] as NamedItem[] },
  );
  protected readonly scales = computed(() =>
    (this.diagnosis()?.scales ?? []).filter((s) => s.isActive),
  );
  protected readonly subtypeGroups = computed(() => {
    const groups = new Map<string, NonNullable<DiagnosisDetails['subtypes']>>();
    for (const s of this.diagnosis()?.subtypes ?? []) {
      if (!s.isActive) continue;
      const key = s.group ?? '';
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    return [...groups.entries()].map(([group, items]) => ({ group, items }));
  });

  constructor() {
    this.model.subtypeIds ??= [];
    this.model.severities ??= [];
    this.model.tests ??= [];
    if (this.model.diagnosisId) this.pick(this.model.diagnosisId);
  }

  protected pick(id: string): void {
    if (this.data.record && id !== this.data.record.diagnosisId) return;
    if (this.diagnosis()?.id !== id) {
      // A different diagnosis has different sub-types, scales and fields.
      if (this.model.diagnosisId !== id) {
        this.model.subtypeIds = [];
        this.model.severities = [];
        this.values = [];
      }
    }
    this.model.diagnosisId = id;
    this.api.diagnosis(id).subscribe({
      next: (d) => this.diagnosis.set(d),
      error: (e: ApiError) => this.error.set(diagnosisErrorKey(e)),
    });
  }

  protected isTaken(id: string): boolean {
    return !this.data.record && this.data.taken.includes(id);
  }

  protected setCode(code: string | null): void {
    this.model.classificationCode = code;
    this.model.classificationSystem = code
      ? ((this.diagnosis()?.codes ?? []).find((c) => c.code === code)?.system ?? null)
      : null;
  }

  // ------------------------------------------------------------ sub-types and severity
  protected hasSubtype(id: string): boolean {
    return !!this.model.subtypeIds?.includes(id);
  }

  protected setSubtype(id: string, group: string, multiple: boolean, on: boolean): void {
    let ids = this.model.subtypeIds ?? [];
    if (on && group && !multiple) {
      const sameGroup = (this.diagnosis()?.subtypes ?? [])
        .filter((s) => (s.group ?? '') === group)
        .map((s) => s.id);
      ids = ids.filter((x) => !sameGroup.includes(x));
    }
    this.model.subtypeIds = on ? [...ids, id] : ids.filter((x) => x !== id);
  }

  protected scaleSides(s: SeverityScaleDto): (string | null)[] {
    return s.perSide ? [...SIDES] : [null];
  }

  /** The numbers of a short scale, offered as a list; a long range is typed instead. */
  protected scaleNumbers(s: SeverityScaleDto): number[] | null {
    const n = s.maxValue - s.minValue + 1;
    return n > 0 && n <= 20 ? Array.from({ length: n }, (_, i) => s.minValue + i) : null;
  }

  /** The band hint of a number, e.g. "Moderate". */
  protected band(s: SeverityScaleDto, value: number | null): LevelDto | null {
    if (value === null) return null;
    return s.levels.find((l) => value >= l.from && value <= l.to) ?? null;
  }

  protected level(s: SeverityScaleDto, side: string | null): number | null {
    return severityOf(this.model.severities ?? [], s.id!, side)?.value ?? null;
  }

  protected setLevel(s: SeverityScaleDto, side: string | null, raw: number | string | null): void {
    const rest = (this.model.severities ?? []).filter(
      (x) => !(x.scaleId === s.id && (x.side ?? null) === side),
    );
    const value = raw === null || raw === '' ? null : Number(raw);
    const ok =
      value !== null && Number.isInteger(value) && value >= s.minValue && value <= s.maxValue;
    this.model.severities = ok ? [...rest, { scaleId: s.id!, value, side }] : rest;
  }

  // ------------------------------------------------------------ tests
  protected addTest(): void {
    (this.model.tests ??= []).push({ instrument: '' } as TestResult);
  }

  protected removeTest(i: number): void {
    this.model.tests?.splice(i, 1);
  }

  protected pickInstrument(t: TestResult, id: string | null): void {
    t.instrumentId = id;
    const item = this.instruments().find((x) => x.id === id);
    if (item) t.instrument = this.isAr() ? item.nameAr : item.nameEn;
  }

  // ------------------------------------------------------------ save
  protected save(): void {
    if (!this.model.diagnosisId) {
      this.error.set('diagnosis.records.pickDiagnosis');
      return;
    }
    const input: StudentDiagnosisInput = this.data.suggestOnly
      ? { diagnosisId: this.model.diagnosisId }
      : {
          ...this.model,
          values: filledValues(this.values),
          tests: (this.model.tests ?? []).filter((t) => t.instrument.trim()),
        };
    this.busy.set(true);
    this.error.set(null);
    const r = this.data.record;
    const call = r
      ? this.api.updateRecord(r, input)
      : this.api.record(
          this.data.studentId,
          input,
          this.data.suggestOnly ? 'Suspected' : this.status,
        );
    call.subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
