import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { MatTooltip } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService, LocalNamePipe, PageHeader, Tag } from '@shared';
import { catchError, map, of } from 'rxjs';
import {
  CODE_SYSTEMS,
  CodeDto,
  DiagnosisDetails,
  DiagnosisInput,
  FIELD_KINDS,
  FieldValue,
  LevelDto,
  OptionDto,
  PER_SIDES,
  ReportFieldDto,
  SeverityScaleDto,
  SubtypeDto,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import { DX_STYLES, DxStatusTag, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { ReportFields } from '../ui/report-fields';
import { categoryTree } from './categories';
import { MetricsEditor } from './metrics-editor';

function blank(): DiagnosisInput {
  return {
    code: '',
    nameAr: '',
    nameEn: '',
    categoryId: '',
    descriptionAr: null,
    descriptionEn: null,
    isFormal: true,
    isComposite: false,
    codes: [],
    subtypes: [],
    scales: [],
    fields: [],
  };
}

function inputOf(d: DiagnosisDetails): DiagnosisInput {
  const copy = structuredClone(d) as DiagnosisDetails;
  return {
    code: copy.code,
    nameAr: copy.nameAr,
    nameEn: copy.nameEn,
    categoryId: copy.categoryId,
    descriptionAr: copy.descriptionAr,
    descriptionEn: copy.descriptionEn,
    isFormal: copy.isFormal,
    isComposite: copy.isComposite,
    codes: copy.codes,
    subtypes: copy.subtypes,
    scales: copy.scales,
    fields: copy.fields.map((f) => ({ ...f, options: f.options ?? [] })),
  };
}

/**
 * A severity scale is a number range min < max within 0–1000 (Q3); its bands lie inside the range, from <= to,
 * without overlapping.
 */
export function rangeValid(s: SeverityScaleDto): boolean {
  const ok = (n: unknown) => typeof n === 'number' && Number.isInteger(n);
  if (
    !ok(s.minValue) ||
    !ok(s.maxValue) ||
    s.minValue < 0 ||
    s.maxValue > 1000 ||
    s.minValue >= s.maxValue
  )
    return false;
  const bands = [...s.levels].sort((a, b) => a.from - b.from);
  return bands.every(
    (b, i) =>
      ok(b.from) &&
      ok(b.to) &&
      b.from <= b.to &&
      b.from >= s.minValue &&
      b.to <= s.maxValue &&
      (i === 0 || bands[i - 1].to < b.from),
  );
}

/** Client-side check before saving: codes and names of every row are filled. Returns an error key or null. */
export function checkDiagnosis(d: DiagnosisInput): string | null {
  const named = (x: { code: string; nameAr: string; nameEn: string }) =>
    !!x.code.trim() && !!x.nameAr.trim() && !!x.nameEn.trim();
  if (!named(d) || !d.categoryId) return 'diagnosis.editor.generalMissing';
  if (d.codes.some((c) => !c.code.trim() || (c.system === 'Other' && !c.systemOther?.trim())))
    return 'diagnosis.editor.codesMissing';
  if (!d.subtypes.every(named)) return 'diagnosis.editor.subtypesMissing';
  if (!d.scales.every((s) => named(s) && s.levels.every(named)))
    return 'diagnosis.editor.scalesMissing';
  if (!d.scales.every(rangeValid)) return 'diagnosis.editor.rangeInvalid';
  if (
    !d.fields.every(
      (f) =>
        named(f) &&
        (!['Choice', 'MultiChoice'].includes(f.kind) ||
          ((f.options ?? []).length > 0 && (f.options ?? []).every(named))),
    )
  )
    return 'diagnosis.editor.fieldsMissing';
  return null;
}

/**
 * A diagnosis of the catalogue (DX2–DX5, R5, R11): tabs General, Codes, Sub-types, Severity scales, Report fields
 * (with a preview of the report form), Evaluation metrics and Usage. Everything but the metrics saves together.
 */
@Component({
  selector: 'app-dx-diagnosis-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    LocalNamePipe,
    AppDatePipe,
    Tag,
    DxStatusTag,
    ReportFields,
    MetricsEditor,
    MatTabGroup,
    MatTab,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
  ],
  templateUrl: './diagnosis-editor.html',
  styles: [
    DX_STYLES,
    `
      .tab-body {
        padding-block: 16px;
      }
      table.dx td mat-form-field {
        inline-size: 100%;
        min-inline-size: 6rem;
      }
      table.dx td.narrow mat-form-field {
        min-inline-size: 4.5rem;
      }
      .nested {
        margin-block: 8px 0;
        padding-inline-start: 16px;
        border-inline-start: 3px solid var(--color-border);
      }
      .preview {
        margin-block-start: 24px;
      }
      dl.usage {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 8px 24px;
        margin: 0;
      }
      dl.usage dt {
        color: var(--color-text-secondary);
      }
      dl.usage dd {
        margin: 0;
      }
    `,
  ],
})
export class DiagnosisEditor {
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  /** Route parameter: a diagnosis id, or `new`. */
  readonly id = input.required<string>();

  protected readonly systems = CODE_SYSTEMS;
  protected readonly kinds = FIELD_KINDS;
  protected readonly perSides = PER_SIDES;
  protected readonly details = signal<DiagnosisDetails | null>(null);
  protected model: DiagnosisInput = blank();
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected previewValues: FieldValue[] = [];
  protected readonly isNew = computed(() => this.id() === 'new');
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));
  protected readonly canReview = computed(() => this.auth.hasPermission(DP.catalogReview));
  protected readonly categories = toSignal(
    this.api.categories(true).pipe(
      map((items) => categoryTree(items)),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private load(id: string): void {
    this.error.set(null);
    if (id === 'new') {
      this.model = blank();
      this.details.set(null);
      this.loaded.set(true);
      return;
    }
    this.api.diagnosis(id).subscribe({
      next: (d) => this.apply(d),
      error: (e: ApiError) => {
        this.loaded.set(true);
        this.error.set(diagnosisErrorKey(e) ?? 'diagnosis.errors.diagnoses_not_found');
      },
    });
  }

  private apply(d: DiagnosisDetails): void {
    this.details.set(d);
    this.model = inputOf(d);
    this.previewValues = [];
    this.loaded.set(true);
  }

  // ------------------------------------------------------------ row helpers
  protected addCode(): void {
    this.model.codes.push({ system: 'ICD10', code: '' } as CodeDto);
  }

  protected addSubtype(): void {
    this.model.subtypes.push({
      code: '',
      nameAr: '',
      nameEn: '',
      group: null,
      multiple: false,
      isActive: true,
    } as SubtypeDto);
  }

  protected addScale(): void {
    this.model.scales.push({
      code: '',
      nameAr: '',
      nameEn: '',
      minValue: 1,
      maxValue: 3,
      levels: [],
      perSide: null,
      required: false,
      isActive: true,
    } as SeverityScaleDto);
  }

  /** A new band starts after the last one (or at the scale's lowest number). */
  protected addLevel(s: SeverityScaleDto): void {
    const from = s.levels.length
      ? Math.min(s.levels[s.levels.length - 1].to + 1, s.maxValue)
      : s.minValue;
    s.levels.push({ code: '', nameAr: '', nameEn: '', from, to: from } as LevelDto);
  }

  protected addField(): void {
    this.model.fields.push({
      code: '',
      nameAr: '',
      nameEn: '',
      kind: 'Number',
      unit: null,
      min: null,
      max: null,
      perSide: null,
      required: false,
      isActive: true,
      options: [],
    } as ReportFieldDto);
  }

  protected addOption(f: ReportFieldDto): void {
    (f.options ??= []).push({ code: '', nameAr: '', nameEn: '', isActive: true } as OptionDto);
  }

  protected removeAt<T>(list: T[], i: number): void {
    list.splice(i, 1);
  }

  protected move<T>(list: T[], i: number, delta: number): void {
    const j = i + delta;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
  }

  protected isSaved(row: { id?: string | null }): boolean {
    return !!row.id;
  }

  protected hasOptions(f: ReportFieldDto): boolean {
    return f.kind === 'Choice' || f.kind === 'MultiChoice';
  }

  // ------------------------------------------------------------ actions
  protected save(): void {
    const problem = checkDiagnosis(this.model);
    this.error.set(problem);
    if (problem) return;
    const input: DiagnosisInput = {
      ...this.model,
      fields: this.model.fields.map((f) => ({
        ...f,
        options: this.hasOptions(f) ? f.options : [],
      })),
    };
    this.busy.set(true);
    const d = this.details();
    const call = d ? this.api.updateDiagnosis(d, input) : this.api.createDiagnosis(input);
    call.subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.notifications.success('diagnosis.saved');
        if (!d) {
          void this.router.navigate(['/diagnosis/diagnoses', saved.id]);
        } else {
          this.apply(saved);
        }
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }

  protected setStatus(active: boolean): void {
    const d = this.details();
    if (!d) return;
    this.api.setDiagnosisStatus(d.id, active).subscribe({
      next: (x) => {
        this.notifications.success('diagnosis.saved');
        this.apply(x);
      },
      error: (e: ApiError) => this.error.set(diagnosisErrorKey(e)),
    });
  }

  protected review(): void {
    const d = this.details();
    if (!d) return;
    this.api.reviewDiagnosis(d.id).subscribe({
      next: (x) => {
        this.notifications.success('diagnosis.saved');
        this.apply(x);
      },
      error: (e: ApiError) => this.error.set(diagnosisErrorKey(e)),
    });
  }

  protected async remove(): Promise<void> {
    const d = this.details();
    if (!d) return;
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.diagnoses.deleteTitle',
      messageKey: 'diagnosis.common.deleteMessage',
      danger: true,
    });
    if (!ok) return;
    this.api.deleteDiagnosis(d.id).subscribe({
      next: () => {
        this.notifications.success('diagnosis.deleted');
        void this.router.navigate(['/diagnosis/diagnoses']);
      },
      error: (e: ApiError) => this.error.set(diagnosisErrorKey(e)),
    });
  }
}
