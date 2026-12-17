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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  AuditTable,
  ConfirmService,
  FormField,
  LocalNamePipe,
  PageHeader,
  usageKindKey,
} from '@shared';
import { catchError, of } from 'rxjs';
import {
  CategoryNode,
  Classification,
  DiagnosisDetails,
  DiagnosisInput,
  DiagnosisNature,
  NATURES,
  UsageItem,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { AUDIT_VIEW, DP } from '../data-access/permissions';
import { CODE_PATTERN } from '../feature-categories/category-dialog';
import { allNodes } from '../feature-categories/tree';
import { DIALOG, diagnosisErrorKey } from '../ui/dx-ui';
import { InUseDialog, usageOf } from '../ui/in-use-dialog';
import { DxStatusChip } from '../ui/status-chip';
import { HasUnsavedChanges } from '../ui/unsaved-changes.guard';
import { ClassificationsTable, classificationProblem } from './classifications-table';

function generalForm() {
  const text = (max: number, required = false) =>
    new FormControl('', {
      nonNullable: true,
      validators: required
        ? [Validators.required, Validators.maxLength(max)]
        : [Validators.maxLength(max)],
    });
  return new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(CODE_PATTERN)],
    }),
    categoryId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    nameAr: text(200, true),
    nameEn: text(200, true),
    shortNameAr: text(100),
    shortNameEn: text(100),
    abbreviation: text(20),
    nature: new FormControl<DiagnosisNature>('Clinical', { nonNullable: true }),
    descriptionAr: text(4000),
    descriptionEn: text(4000),
  });
}

const orNull = (s: string) => s.trim() || null;

/**
 * A diagnosis (Diagnosis v2 step 1, frontend.md §3.3): General, Classifications, Usage and History tabs. A new one
 * is saved as Draft; Activate and Deactivate sit in the header. Without the manage permission everything is
 * read-only.
 */
@Component({
  selector: 'app-dx-diagnosis-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    LocalNamePipe,
    AppDatePipe,
    AuditTable,
    DxStatusChip,
    ClassificationsTable,
    MatTabGroup,
    MatTab,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    MatIcon,
  ],
  templateUrl: './diagnosis-form.html',
  styleUrl: './diagnosis-form.css',
})
export class DiagnosisForm implements HasUnsavedChanges {
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  /** Route parameter; absent on `/new`. */
  readonly id = input<string | undefined>(undefined);

  protected readonly isNew = computed(() => !this.id() || this.id() === 'new');
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));
  protected readonly canAudit = computed(() => this.auth.hasPermission(AUDIT_VIEW));
  protected readonly natures = NATURES;

  protected readonly form = generalForm();
  protected readonly classifications = signal<Classification[]>([]);
  protected readonly details = signal<DiagnosisDetails | null>(null);
  protected readonly usage = signal<UsageItem[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly savedClassifications = signal('[]');

  private readonly tree = toSignal(
    this.api.tree(true).pipe(catchError(() => of([] as CategoryNode[]))),
    {
      initialValue: [] as CategoryNode[],
    },
  );
  /** Active categories, plus the current one even when inactive so it still shows. */
  protected readonly categories = computed(() => {
    const current = this.details()?.categoryId;
    return allNodes(this.tree()).filter((c) => c.isActive || c.id === current);
  });

  protected readonly history = (page: number, pageSize: number) =>
    this.api.history(this.id()!, page, pageSize);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => (id && id !== 'new' ? this.load(id) : this.reset(null)));
    });
    effect(() => {
      if (this.canManage()) this.form.enable({ emitEvent: false });
      else this.form.disable({ emitEvent: false });
      if (!this.isNew()) this.form.controls.code.disable({ emitEvent: false });
    });
  }

  hasUnsavedChanges(): boolean {
    return (
      this.canManage() &&
      !this.busy() &&
      (this.form.dirty || JSON.stringify(this.classifications()) !== this.savedClassifications())
    );
  }

  private load(id: string): void {
    this.loading.set(true);
    this.api.diagnosis(id).subscribe({
      next: (d) => {
        this.loading.set(false);
        this.reset(d);
      },
      error: (e: ApiError) => {
        this.loading.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
    this.api
      .diagnosisUsage(id)
      .pipe(catchError(() => of([] as UsageItem[])))
      .subscribe((u) => this.usage.set(u));
  }

  private reset(d: DiagnosisDetails | null): void {
    this.details.set(d);
    this.form.reset({
      code: d?.code ?? '',
      categoryId: d?.categoryId ?? '',
      nameAr: d?.nameAr ?? '',
      nameEn: d?.nameEn ?? '',
      shortNameAr: d?.shortNameAr ?? '',
      shortNameEn: d?.shortNameEn ?? '',
      abbreviation: d?.abbreviation ?? '',
      nature: d?.nature ?? 'Clinical',
      descriptionAr: d?.descriptionAr ?? '',
      descriptionEn: d?.descriptionEn ?? '',
    });
    const rows = d?.classifications.map((c) => ({ ...c })) ?? [];
    this.classifications.set(rows);
    this.savedClassifications.set(JSON.stringify(rows));
  }

  private input(): DiagnosisInput {
    const v = this.form.getRawValue();
    return {
      code: v.code.trim().toUpperCase(),
      categoryId: v.categoryId,
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      shortNameAr: orNull(v.shortNameAr),
      shortNameEn: orNull(v.shortNameEn),
      abbreviation: orNull(v.abbreviation),
      nature: v.nature,
      descriptionAr: orNull(v.descriptionAr),
      descriptionEn: orNull(v.descriptionEn),
      classifications: this.classifications().map((c) => ({
        ...c,
        standardCode: c.standardCode.trim(),
        officialName: c.officialName.trim(),
        systemOther: c.system === 'Other' ? (c.systemOther?.trim() ?? null) : null,
        referenceUrl: c.referenceUrl?.trim() || null,
      })),
    };
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('diagnosis.form.generalMissing');
      return;
    }
    const problem = classificationProblem(this.classifications());
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const d = this.details();
    const call = d
      ? this.api.updateDiagnosis(d, this.input())
      : this.api.createDiagnosis(this.input());
    call.subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.notifications.success('diagnosis.saved');
        this.reset(saved);
        if (!d) void this.router.navigate(['/diagnosis/diagnoses', saved.id], { replaceUrl: true });
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(
          e.status === 409 && e.code === 'common.concurrency_conflict'
            ? 'diagnosis.form.changedElsewhere'
            : diagnosisErrorKey(e),
        );
      },
    });
  }

  protected setActive(active: boolean): void {
    const d = this.details();
    if (!d) return;
    if (this.hasUnsavedChanges()) {
      this.error.set('diagnosis.form.saveFirst');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    (active ? this.api.activate(d) : this.api.deactivate(d)).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.notifications.success(
          active ? 'diagnosis.diagnoses.activated' : 'diagnosis.diagnoses.deactivated',
        );
        this.reset(saved);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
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
        this.reset(null);
        void this.router.navigate(['/diagnosis/diagnoses']);
      },
      error: (e: ApiError) => {
        const usage = usageOf(e);
        if (e.status === 409 && usage.length) {
          this.dialog.open(InUseDialog, {
            ...DIALOG,
            data: { subject: 'diagnosis', name: `${d.nameAr} / ${d.nameEn}`, usage },
          });
          return;
        }
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }

  protected kindKey(kind: string): string {
    return usageKindKey(kind);
  }
}
