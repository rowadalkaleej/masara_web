import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, localName } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MedicalDiagnosisItem } from '../data-access/models';
import { diagnosisErrorKey, isOutOfReach, isOutdated } from '../ui/diagnosis-ui';
import {
  AddMedicalDiagnosisDialog,
  AddMedicalDiagnosisResult,
} from './add-medical-diagnosis-dialog';
import { MedicalDiagnosisRecord } from './medical-diagnosis-record';

/**
 * The student's medical diagnoses, in the order of the API: the newest entered first. Supervisors and care team
 * specialists add one; only Supervisors mark a Current one "no longer applies". A record is never edited or deleted.
 */
@Component({
  selector: 'app-medical-diagnoses-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon, MedicalDiagnosisRecord],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.medical.title' | transloco }}</h2>
        @if (canAdd()) {
          <button matButton="filled" type="button" (click)="add()">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.medical.add' | transloco }}
          </button>
        }
      </div>
      @for (r of records(); track r.id) {
        <app-medical-diagnosis-record [record]="r">
          @if (canEdit() && r.state === 'Current') {
            <button
              matButton="outlined"
              type="button"
              [disabled]="busy()"
              (click)="noLongerApplies(r)"
            >
              {{ 'diagnosis.medical.noLongerApplies.action' | transloco }}
            </button>
          }
        </app-medical-diagnosis-record>
      } @empty {
        <p class="muted">{{ 'diagnosis.medical.empty' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block-end: 12px;
    }
    .title .card-title {
      margin: 0;
    }
    app-medical-diagnosis-record + app-medical-diagnosis-record {
      margin-block-start: 16px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class MedicalDiagnosesCard {
  private readonly api = inject(DiagnosisApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);

  readonly studentId = input.required<string>();
  readonly records = input.required<readonly MedicalDiagnosisItem[]>();
  readonly canAdd = input.required<boolean>();
  readonly canEdit = input.required<boolean>();
  readonly added = output<MedicalDiagnosisItem>();
  readonly changed = output<MedicalDiagnosisItem>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly busy = signal(false);

  protected add(): void {
    this.dialog
      .open<AddMedicalDiagnosisDialog, string, AddMedicalDiagnosisResult>(
        AddMedicalDiagnosisDialog,
        {
          width: '48rem',
          maxWidth: 'calc(100vw - 32px)',
          // A click outside must not lose what was typed.
          disableClose: true,
          data: this.studentId(),
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated.emit(result.error);
        } else {
          this.notifications.success('diagnosis.medical.added');
          this.added.emit(result.item);
        }
      });
  }

  protected async noLongerApplies(record: MedicalDiagnosisItem): Promise<void> {
    const { nameAr, nameEn } = record.diagnosis;
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.medical.noLongerApplies.title',
      messageKey: 'diagnosis.medical.noLongerApplies.message',
      params: { name: localName(this.language.code(), nameAr, nameEn) },
      acceptKey: 'diagnosis.medical.noLongerApplies.action',
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.api.markNoLongerApplies(record).subscribe({
      next: (item) => {
        this.busy.set(false);
        this.notifications.success('diagnosis.saved');
        this.changed.emit(item);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutdated(e) || isOutOfReach(e)) {
          this.outdated.emit(e);
          return;
        }
        const key = diagnosisErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }
}
