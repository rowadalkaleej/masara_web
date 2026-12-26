import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ApiError, NotificationService, SpecialEducationScopeService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import { SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import {
  FileOpeningsData,
  FileOpeningsDialog,
} from '../feature-student-diagnosis/file-openings-dialog';
import { DX_STYLES, DialogResult, DxNamePipe, diagnosisErrorKey, saveAs } from '../ui/diagnosis-ui';
import { OutsideReportDialog } from './outside-report-dialog';

/** The outside centre's report that a section is completed from, with its file for those who may open it. */
@Component({
  selector: 'app-outside-report-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DxNamePipe, MatButton],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.sections.outside.title' | transloco }}</h2>
        @if (section().canCompleteFromOutsideReport) {
          <button matButton="outlined" type="button" [disabled]="busy()" (click)="edit()">
            {{
              'diagnosis.sections.outside.' + (section().outsideReport ? 'change' : 'complete')
                | transloco
            }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (section().outsideReport; as report) {
        <dl class="fields">
          <dt>{{ 'diagnosis.sections.outside.centre' | transloco }}</dt>
          <dd dir="auto">{{ report.centreName }}</dd>
          @if (section().canOpenOutsideReport) {
            <dt>{{ 'diagnosis.sections.outside.file' | transloco }}</dt>
            <dd>
              <button type="button" class="link-button" [disabled]="opening()" (click)="open()">
                <span class="cdk-visually-hidden">{{
                  'diagnosis.files.download' | transloco
                }}</span>
                <bdi>{{ report.fileName }}</bdi>
              </button>
              @if (canSeeOpenings()) {
                <button matButton type="button" (click)="showOpenings()">
                  {{ 'diagnosis.files.openings.show' | transloco }}
                </button>
              }
            </dd>
          }
          <dt>{{ 'diagnosis.sections.outside.addedBy' | transloco }}</dt>
          <dd>
            {{ report.addedBy | dxName }} · <bdi>{{ report.addedAt | appDate: 'datetime' }}</bdi>
          </dd>
        </dl>
      } @else {
        <p class="muted">{{ 'diagnosis.sections.outside.none' | transloco }}</p>
      }
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      .title {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-block-end: 12px;
      }
      .title .card-title,
      p {
        margin: 0;
      }
    `,
  ],
})
export class OutsideReportCard {
  private readonly api = inject(SectionsApi);
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);
  private readonly notifications = inject(NotificationService);
  private readonly scope = inject(SpecialEducationScopeService).scope;

  readonly section = input.required<SectionDetails>();
  readonly busy = input.required<boolean>();
  readonly changed = output<SectionDetails>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  /** For the Supervisors of the branch. Once a diagnosis is closed, its section no longer says who they are. */
  protected readonly canSeeOpenings = computed(() => {
    const { isHeadSupervisor, supervisorBranches } = this.scope();
    return (
      isHeadSupervisor || supervisorBranches.some((b) => b.id === this.section().student.branchId)
    );
  });
  protected readonly opening = signal(false);
  protected readonly error = signal<string | null>(null);

  protected edit(): void {
    this.error.set(null);
    this.dialog
      .open<OutsideReportDialog, SectionDetails, DialogResult<SectionDetails>>(
        OutsideReportDialog,
        {
          width: '40rem',
          maxWidth: 'calc(100vw - 32px)',
          // A click outside must not lose what was filled in.
          disableClose: true,
          data: this.section(),
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated.emit(result.error);
          return;
        }
        this.changed.emit(result.done);
        this.notifications.success('diagnosis.saved');
      });
  }

  protected showOpenings(): void {
    const { id, outsideReport } = this.section();
    this.dialog.open<FileOpeningsDialog, FileOpeningsData>(FileOpeningsDialog, {
      width: '32rem',
      maxWidth: 'calc(100vw - 32px)',
      data: {
        fileName: outsideReport?.fileName ?? '',
        hintKey: 'diagnosis.sections.outside.openingsOfReplaced',
        load: () => this.api.outsideReportOpenings(id),
      },
    });
  }

  protected open(): void {
    const { id, outsideReport } = this.section();
    if (!outsideReport) return;
    this.opening.set(true);
    this.error.set(null);
    this.api.outsideReportFile(id).subscribe({
      next: (blob) => {
        this.opening.set(false);
        saveAs(this.document, blob, outsideReport.fileName ?? '');
      },
      error: (e: ApiError) => {
        this.opening.set(false);
        // The error body of a file request is not read as JSON, so its code is lost: go by the status.
        this.error.set(
          e.status === 404 ? 'diagnosis.errors.medical_files.not_found' : diagnosisErrorKey(e),
        );
      },
    });
  }
}
