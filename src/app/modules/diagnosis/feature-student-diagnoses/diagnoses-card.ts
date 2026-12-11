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
import { NgTemplateOutlet } from '@angular/common';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { FormsModule } from '@angular/forms';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService, Tag } from '@shared';
import {
  ATTACHMENT_KINDS,
  RecordStatus,
  StudentDiagnosis,
  StudentRights,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import {
  DIALOG,
  DX_STYLES,
  DxPairPipe,
  DxStatusTag,
  ReasonDialog,
  ReasonDialogData,
  WIDE_DIALOG,
  diagnosisErrorKey,
  saveBlob,
} from '../ui/diagnosis-ui';
import { RecordDialog, RecordDialogData } from './record-dialog';

/** The moves a status allows (DX5), mirrored from the API so only possible actions are offered. */
export const MOVES: Record<RecordStatus, RecordStatus[]> = {
  Suspected: ['UnderAssessment', 'Confirmed', 'RuledOut'],
  UnderAssessment: ['Confirmed', 'RuledOut'],
  Confirmed: ['NoLongerApplies'],
  RuledOut: [],
  NoLongerApplies: [],
};

/** Whether the caller may move a record to a status: confirming needs `verify`, the rest `manage`. */
export function canMove(r: StudentDiagnosis, to: RecordStatus, rights: StudentRights): boolean {
  if (!MOVES[r.status].includes(to)) return false;
  return to === 'Confirmed' ? rights.canVerify : rights.canManage;
}

/**
 * The student's diagnoses (W4): confirmed first with the primary marked, then suspected and under assessment, and
 * closed ones collapsed. Each row opens its details: report, values, tests, attachments and status history.
 */
@Component({
  selector: 'app-dx-diagnoses-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    TranslocoPipe,
    AppDatePipe,
    Tag,
    DxStatusTag,
    DxPairPipe,
    MatButton,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatSelect,
    MatOption,
  ],
  templateUrl: './diagnoses-card.html',
  styles: [
    DX_STYLES,
    `
      .group-title {
        margin: 16px 0 8px;
        font-size: 14px;
        color: var(--color-text-secondary);
      }
      .record {
        border: 1px solid var(--color-border);
        border-radius: var(--radius-sm);
        padding: 12px;
        margin-block-end: 8px;
      }
      .record-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .record-head strong {
        font-size: 15px;
      }
      dl.facts {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
        gap: 8px 24px;
        margin: 12px 0 0;
      }
      dl.facts div {
        display: flex;
        flex-direction: column;
      }
      dl.facts dt {
        font-size: 13px;
        color: var(--color-text-secondary);
      }
      dl.facts dd {
        margin: 0;
      }
      .files {
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
      }
      .files li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .upload mat-form-field {
        inline-size: 12rem;
      }
      details summary {
        cursor: pointer;
        color: var(--color-text-secondary);
        margin-block: 12px 8px;
      }
    `,
  ],
})
export class DiagnosesCard {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  readonly studentId = input.required<string>();
  readonly rights = input.required<StudentRights>();

  private readonly language = inject(LanguageService);
  protected readonly isAr = computed(() => this.language.code() === 'ar');
  protected readonly kinds = ATTACHMENT_KINDS;
  protected readonly records = signal<StudentDiagnosis[]>([]);
  protected readonly open = signal<string | null>(null);
  protected uploadKind = 'Report';
  protected readonly confirmed = computed(() =>
    this.records()
      .filter((r) => r.status === 'Confirmed')
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
  );
  protected readonly pending = computed(() =>
    this.records().filter((r) => r.status === 'Suspected' || r.status === 'UnderAssessment'),
  );
  protected readonly closed = computed(() =>
    this.records().filter((r) => r.status === 'RuledOut' || r.status === 'NoLongerApplies'),
  );
  protected readonly canAdd = computed(() => this.rights().canManage || this.rights().canSuggest);

  constructor() {
    effect(() => {
      const id = this.studentId();
      untracked(() => this.load(id));
    });
  }

  private load(id: string): void {
    this.api.studentDiagnoses(id).subscribe({
      next: (r) => this.records.set(r),
      error: () => this.records.set([]),
    });
  }

  private reload = {
    next: () => {
      this.notifications.success('diagnosis.saved');
      this.load(this.studentId());
    },
    error: (e: ApiError) => this.fail(e),
  };

  private fail(e: ApiError): void {
    const key = diagnosisErrorKey(e);
    if (key) this.notifications.error(key);
  }

  protected moves(r: StudentDiagnosis): RecordStatus[] {
    return MOVES[r.status].filter((to) => canMove(r, to, this.rights()));
  }

  protected toggle(r: StudentDiagnosis): void {
    this.open.update((id) => (id === r.id ? null : r.id));
  }

  protected edit(r: StudentDiagnosis | null): void {
    const data: RecordDialogData = {
      studentId: this.studentId(),
      record: r,
      suggestOnly: !this.rights().canManage,
      taken: this.records()
        .filter((x) => x.status !== 'RuledOut' && x.status !== 'NoLongerApplies')
        .map((x) => x.diagnosisId),
    };
    this.dialog
      .open(RecordDialog, { ...WIDE_DIALOG, data })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.load(this.studentId());
      });
  }

  protected move(r: StudentDiagnosis, to: RecordStatus): void {
    const data: ReasonDialogData = {
      titleKey: `diagnosis.records.moveTo.${to}`,
      messageKey: to === 'Confirmed' ? 'diagnosis.records.confirmHint' : undefined,
      required: to === 'RuledOut' || to === 'NoLongerApplies',
      confirmKey: 'common.confirm',
    };
    this.dialog
      .open(ReasonDialog, { ...DIALOG, data })
      .afterClosed()
      .subscribe((reason: string | undefined) => {
        if (reason === undefined) return;
        this.api.changeStatus(r, to, reason || null).subscribe(this.reload);
      });
  }

  protected setPrimary(r: StudentDiagnosis, primary: boolean): void {
    this.api.setPrimary(r, primary).subscribe(this.reload);
  }

  protected reevaluate(r: StudentDiagnosis): void {
    this.dialog
      .open(ReasonDialog, {
        ...DIALOG,
        data: {
          titleKey: 'diagnosis.records.reevaluate',
          messageKey: 'diagnosis.records.reevaluateHint',
          required: false,
          confirmKey: 'common.confirm',
        } satisfies ReasonDialogData,
      })
      .afterClosed()
      .subscribe((reason: string | undefined) => {
        if (reason === undefined) return;
        this.api.reevaluate(r, reason || null).subscribe(this.reload);
      });
  }

  protected async remove(r: StudentDiagnosis): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.records.deleteTitle',
      messageKey: 'diagnosis.records.deleteMessage',
      danger: true,
    });
    if (ok) this.api.deleteRecord(r).subscribe(this.reload);
  }

  protected upload(r: StudentDiagnosis, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.api.upload(r, this.uploadKind, file).subscribe(this.reload);
  }

  protected download(r: StudentDiagnosis, id: string, name: string): void {
    this.api.download(r, id).subscribe({
      next: (blob) => saveBlob(blob, name),
      error: (e: ApiError) => this.fail(e),
    });
  }

  protected async removeFile(r: StudentDiagnosis, id: string): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.records.removeFileTitle',
      messageKey: 'diagnosis.common.deleteMessage',
      danger: true,
    });
    if (ok) this.api.deleteAttachment(r, id).subscribe(this.reload);
  }

  protected size(bytes: number): string {
    return bytes > 1_048_576
      ? `${(bytes / 1_048_576).toFixed(1)} MB`
      : `${Math.ceil(bytes / 1024)} KB`;
  }

  protected severity(r: StudentDiagnosis, ar: boolean): string {
    return (ar ? r.severityLabelsAr : r.severityLabelsEn).join(' · ');
  }
}
