import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { Consent } from '../data-access/models';
import {
  FileOpeningsData,
  FileOpeningsDialog,
} from '../feature-student-diagnosis/file-openings-dialog';
import { DX_STYLES, DxNamePipe, diagnosisErrorKey, saveAs } from '../ui/diagnosis-ui';

/** One saved consent with its file, the current one or one that was replaced. */
@Component({
  selector: 'app-consent-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DxNamePipe, MatButton],
  template: `
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <dl class="fields">
      <dt>{{ 'diagnosis.consent.date' | transloco }}</dt>
      <dd>{{ consent().consentDate | appDate }}</dd>
      <dt>{{ 'diagnosis.consent.file' | transloco }}</dt>
      <dd>
        <button type="button" class="link-button" [disabled]="downloading()" (click)="download()">
          <span class="cdk-visually-hidden">{{ 'diagnosis.consent.download' | transloco }}</span>
          <bdi>{{ consent().fileName }}</bdi>
        </button>
        @if (canSeeOpenings()) {
          <button matButton type="button" (click)="showOpenings()">
            {{ 'diagnosis.files.openings.show' | transloco }}
            <span class="cdk-visually-hidden">{{ consent().fileName }}</span>
          </button>
        }
      </dd>
      <dt>{{ 'diagnosis.consent.recordedBy' | transloco }}</dt>
      <dd>
        {{ consent().recordedBy | dxName }} ·
        <bdi>{{ consent().recordedAt | appDate: 'datetime' }}</bdi>
      </dd>
      @if (replacedAt(); as at) {
        <dt>{{ 'diagnosis.consent.replacedAt' | transloco }}</dt>
        <dd>
          <bdi>{{ at | appDate: 'datetime' }}</bdi>
        </dd>
      }
    </dl>
  `,
  styles: DX_STYLES,
})
export class ConsentRecord {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);

  readonly diagnosisId = input.required<string>();
  readonly consent = input.required<Consent>();
  /** Null for the current one. */
  readonly replacedAt = input<string | null>(null);
  readonly canSeeOpenings = input.required<boolean>();

  protected readonly downloading = signal(false);
  /** Of the file that shows: a replacement starts without the error of the one before it. */
  protected readonly error = linkedSignal<string, string | null>({
    source: () => this.consent().id,
    computation: () => null,
  });

  protected showOpenings(): void {
    const { id, fileName } = this.consent();
    const diagnosisId = this.diagnosisId();
    this.dialog.open<FileOpeningsDialog, FileOpeningsData>(FileOpeningsDialog, {
      width: '32rem',
      maxWidth: 'calc(100vw - 32px)',
      data: { fileName, load: () => this.api.consentOpenings(diagnosisId, id) },
    });
  }

  protected download(): void {
    const { id, fileName } = this.consent();
    this.downloading.set(true);
    this.error.set(null);
    this.api.consentFile(this.diagnosisId(), id).subscribe({
      next: (blob) => {
        this.downloading.set(false);
        saveAs(this.document, blob, fileName);
      },
      error: (e: ApiError) => {
        this.downloading.set(false);
        // The error body of a file request is not read as JSON, so its code is lost: go by the status.
        this.error.set(
          e.status === 404 ? 'diagnosis.errors.consent.not_found' : diagnosisErrorKey(e),
        );
      },
    });
  }
}
