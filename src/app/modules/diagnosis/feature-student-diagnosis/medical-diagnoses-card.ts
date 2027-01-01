import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  LocalNamePipe,
  focusAfterRemoval,
  localName,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MedicalDiagnosisItem } from '../data-access/models';
import { GuardianVisibility } from '../feature-guardian-visibility/guardian-visibility';
import { diagnosisErrorKey, isOutOfReach, isOutdated } from '../ui/diagnosis-ui';
import { AttachedFile } from './attach-file-dialog';
import {
  AddMedicalDiagnosisDialog,
  AddMedicalDiagnosisResult,
  FailedFile,
} from './add-medical-diagnosis-dialog';
import { MedicalDiagnosisRecord } from './medical-diagnosis-record';
import { MedicalFiles } from './medical-files';
import { ReportExpectationControl } from './report-expectation';

/**
 * The student's medical diagnoses, in the order of the API: the newest entered first. Supervisors and care team
 * specialists add one and attach files; only Supervisors mark a Current one "no longer applies" and say what is
 * expected of a report. A record is never edited or deleted.
 */
@Component({
  selector: 'app-medical-diagnoses-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    MatButton,
    MatIcon,
    GuardianVisibility,
    MedicalDiagnosisRecord,
    ReportExpectationControl,
    MedicalFiles,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.medical.title' | transloco }}</h2>
        @if (canAdd()) {
          <button matButton="filled" type="button" data-after-removal="add" (click)="add()">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.medical.add' | transloco }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (failed(); as f) {
        <div class="alert alert-danger" role="alert">
          <div>
            <app-sentence
              key="diagnosis.files.failed"
              [params]="{ name: f.record.diagnosis | localName }"
            />
            <ul>
              @for (file of f.files; track $index) {
                <li>
                  <bdi>{{ file.name }}</bdi>
                  @if (file.reason) {
                    · {{ file.reason | transloco }}
                  }
                </li>
              }
            </ul>
            <button
              type="button"
              class="link-button"
              data-removes="failed"
              (click)="failed.set(null)"
            >
              {{ 'common.close' | transloco }}
            </button>
          </div>
        </div>
      }
      @for (r of records(); track r.id) {
        <app-medical-diagnosis-record [record]="r">
          <app-guardian-visibility
            kind="record"
            [partId]="r.id"
            [name]="r.diagnosis | localName"
            [isHidden]="r.isHiddenFromGuardian"
            [canHide]="canHide()"
            [isWithinSight]="true"
            (changed)="changed.emit({ ...r, isHiddenFromGuardian: $event })"
            (outdated)="outdated.emit($event)"
          />
          @if (canEdit() && r.state === 'Current') {
            <button
              matButton="outlined"
              type="button"
              data-removes
              [appWaits]="busy()"
              (click)="noLongerApplies(r)"
            >
              {{ 'diagnosis.medical.noLongerApplies.action' | transloco }}
            </button>
          }
          <app-report-expectation
            [record]="r"
            [canEdit]="canEdit()"
            (changed)="changed.emit($event)"
            (outdated)="outdated.emit($event)"
          />
          <app-medical-files
            [record]="r"
            [canAttach]="canAdd()"
            [canOpen]="canOpenFiles()"
            [canSeeOpenings]="canEdit()"
            [canHide]="canHide()"
            (attached)="attached($event)"
            (changed)="changed.emit($event)"
            (outdated)="outdated.emit($event)"
          />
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
    ul {
      margin: 4px 0;
      padding-inline-start: 16px;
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
  /** Mark a record "no longer applies", say what is expected of its report and see who opened a file. */
  readonly canEdit = input.required<boolean>();
  /** Add a medical diagnosis and attach files. */
  readonly canAdd = input.required<boolean>();
  readonly canOpenFiles = input.required<boolean>();
  /** Hide a record or a file from the guardian and show it again. */
  readonly canHide = input.required<boolean>();
  readonly added = output<MedicalDiagnosisItem>();
  readonly changed = output<MedicalDiagnosisItem>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The files of a new record that could not be attached. The record itself is saved. */
  protected readonly failed = signal<{ record: MedicalDiagnosisItem; files: FailedFile[] } | null>(
    null,
  );

  constructor() {
    focusAfterRemoval(() => [this.records(), this.failed()]);
  }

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
          this.failed.set(
            result.failed.length ? { record: result.item, files: result.failed } : null,
          );
          this.added.emit(result.item);
        }
      });
  }

  protected attached({ item, fileName }: AttachedFile): void {
    this.failed.update((failed) => {
      if (failed?.record.id !== item.id) return failed;
      // One at a time: a phone gives several photos the same name.
      const index = failed.files.findIndex((f) => f.name === fileName);
      const files = failed.files.filter((_, i) => i !== index);
      return files.length ? { ...failed, files } : null;
    });
    this.notifications.success('diagnosis.files.attached');
    this.changed.emit(item);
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
    this.error.set(null);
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
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
