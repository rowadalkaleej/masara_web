import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, saveAs, WaitsDirective, TextLangDirective } from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { ReportUploadsApi } from '../data-access/report-uploads.api';
import { MedicalDiagnosisItem, WaitingUpload } from '../data-access/models';
import { DxNamePipe, diagnosisErrorKey, isOutOfReach } from '../ui/diagnosis-ui';
import { AcceptUploadData, AcceptUploadDialog, AcceptUploadResult } from './accept-upload-dialog';

/**
 * What the student's guardians sent and nobody has accepted yet, the oldest first. For those who may accept it: the
 * page leaves the card out for anyone else. Nothing shows while nothing waits.
 */
@Component({
  selector: 'app-waiting-uploads-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    LoadFailed,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @if (uploads().length || failed()) {
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.uploads.title' | transloco }}</h2>
        @if (failed()) {
          <app-load-failed (retry)="again.next()" />
        } @else {
          <p class="muted">{{ 'diagnosis.uploads.hint' | transloco }}</p>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <ul>
            @for (u of uploads(); track u.id) {
              <li>
                <div class="file">
                  <button
                    type="button"
                    class="link-button"
                    [appWaits]="opening() === u.id"
                    (click)="open(u)"
                  >
                    <span class="cdk-visually-hidden">{{
                      'diagnosis.files.download' | transloco
                    }}</span>
                    <bdi>{{ u.fileName }}</bdi>
                  </button>
                  <div class="muted">
                    {{ 'diagnosis.uploads.sentBy' | transloco }}
                    <bdi>{{ u.uploadedBy | dxName }}</bdi> ·
                    <bdi>{{ u.uploadedAt | appDate: 'datetime' }}</bdi>
                  </div>
                </div>
                <button matButton="outlined" type="button" (click)="accept(u)">
                  {{ 'diagnosis.uploads.accept.action' | transloco }}
                  <span class="cdk-visually-hidden">{{ u.fileName }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
  styles: `
    section {
      margin-block-start: 16px;
    }
    p {
      margin: 0 0 4px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-block: 12px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .file {
      flex: 1 1 14rem;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .file .muted {
      font-size: 13px;
    }
    .link-button {
      text-align: start;
    }
  `,
})
export class WaitingUploadsCard {
  private readonly api = inject(ReportUploadsApi);
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);
  private readonly notifications = inject(NotificationService);

  readonly studentId = input.required<string>();
  /** The medical diagnoses an upload can be attached to. */
  readonly records = input.required<readonly MedicalDiagnosisItem[]>();
  /** The record that has the file now: one of the student's, or a new one. */
  readonly accepted = output<MedicalDiagnosisItem>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly uploads = signal<WaitingUpload[]>([]);
  protected readonly failed = signal(false);
  protected readonly again = new Subject<void>();
  /** The id of the upload whose file is being read. */
  protected readonly opening = signal<string | null>(null);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);

  constructor() {
    merge(toObservable(this.studentId), this.again)
      .pipe(
        switchMap(() => {
          this.uploads.set([]);
          this.failed.set(false);
          this.error.set(null);
          return this.api.waiting(this.studentId()).pipe(
            catchError((e: ApiError) => {
              // Whoever may no longer accept is told nothing of what waits, not even that it could not be read.
              this.failed.set(!isOutOfReach(e));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((uploads) => this.uploads.set(uploads));
  }

  protected open(upload: WaitingUpload): void {
    this.opening.set(upload.id);
    this.error.set(null);
    this.api.waitingFile(upload.id).subscribe({
      next: (blob) => {
        this.opening.set(null);
        saveAs(this.document, blob, upload.fileName);
      },
      error: (e: ApiError) => {
        this.opening.set(null);
        // The error body of a file request is not read as JSON, so its code is lost: go by the status.
        this.error.set(
          e.status === 404 ? 'diagnosis.errors.report_uploads.not_found' : diagnosisErrorKey(e),
        );
      },
    });
  }

  protected accept(upload: WaitingUpload): void {
    this.dialog
      .open<AcceptUploadDialog, AcceptUploadData, AcceptUploadResult>(AcceptUploadDialog, {
        width: '48rem',
        maxWidth: 'calc(100vw - 32px)',
        // A click outside must not lose what was typed.
        disableClose: true,
        data: { upload, records: this.records() },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.again.next();
          this.outdated.emit(result.error);
          return;
        }
        this.error.set(null);
        this.uploads.update((uploads) => uploads.filter((u) => u.id !== upload.id));
        this.notifications.success('diagnosis.uploads.accept.done');
        this.accepted.emit(result.item);
      });
  }
}
