import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  FILE_OPENINGS_DIALOG,
  FileOpeningsData,
  FileOpeningsDialog,
  saveAs,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MedicalDiagnosisItem, MedicalFile } from '../data-access/models';
import { GuardianVisibility } from '../feature-guardian-visibility/guardian-visibility';
import { DxNamePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { AttachFileDialog, AttachFileResult, AttachedFile } from './attach-file-dialog';

/** The files of one medical diagnosis, the oldest first. Nothing at all for someone who may not list them. */
@Component({
  selector: 'app-medical-files',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    GuardianVisibility,
    MatButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @if (record().files; as files) {
      <div class="head">
        <h4>{{ 'diagnosis.files.title' | transloco }}</h4>
        @if (canAttach()) {
          <button matButton="outlined" type="button" (click)="attach()">
            <mat-icon svgIcon="attach_file" /> {{ 'diagnosis.files.attach' | transloco }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <ul>
        @for (f of files; track f.id) {
          <li>
            <div class="file">
              @if (canOpen()) {
                <button
                  type="button"
                  class="link-button"
                  [appWaits]="opening() === f.id"
                  (click)="open(f)"
                >
                  <span class="cdk-visually-hidden">{{
                    'diagnosis.files.download' | transloco
                  }}</span>
                  <bdi>{{ f.fileName }}</bdi>
                </button>
              } @else {
                <bdi>{{ f.fileName }}</bdi>
              }
              @if (f.guardianUpload; as g) {
                <div class="muted">
                  {{ 'diagnosis.files.kinds.' + f.kind | transloco }} ·
                  {{ 'diagnosis.files.fromGuardian' | transloco }}
                </div>
                <div class="muted">
                  {{ 'diagnosis.uploads.sentBy' | transloco }}
                  <bdi>{{ g.uploadedBy | dxName }}</bdi> ·
                  <bdi>{{ g.uploadedAt | appDate: 'datetime' }}</bdi>
                </div>
                <div class="muted">
                  {{ 'diagnosis.uploads.acceptedBy' | transloco }}
                  <bdi>{{ g.acceptedBy | dxName }}</bdi> ·
                  <bdi>{{ g.acceptedAt | appDate: 'datetime' }}</bdi>
                </div>
              } @else {
                <div class="muted">
                  {{ 'diagnosis.files.kinds.' + f.kind | transloco }} ·
                  <bdi>{{ f.attachedBy | dxName }}</bdi> ·
                  <bdi>{{ f.attachedAt | appDate: 'datetime' }}</bdi>
                </div>
              }
            </div>
            <div class="actions">
              <app-guardian-visibility
                kind="file"
                [partId]="f.id"
                [name]="f.fileName"
                [isHidden]="f.isHiddenFromGuardian"
                [canHide]="canHide()"
                [isWithinSight]="!record().isHiddenFromGuardian"
                (changed)="visibilityChanged(f, $event)"
                (outdated)="outdated.emit($event)"
              />
              @if (canSeeOpenings()) {
                <button matButton type="button" (click)="showOpenings(f)">
                  {{ 'common.files.openings.show' | transloco }}
                  <span class="cdk-visually-hidden">{{ f.fileName }}</span>
                </button>
              }
            </div>
          </li>
        }
      </ul>
      @if (!files.length) {
        <p class="muted">{{ 'diagnosis.files.empty' | transloco }}</p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block-start: 12px;
    }
    h4 {
      margin: 0;
      font-size: 14px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 8px;
      padding-block: 8px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .file {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
    .link-button {
      text-align: start;
    }
    .muted {
      font-size: 12px;
    }
    p {
      margin: 4px 0 0;
    }
  `,
})
export class MedicalFiles {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);

  readonly record = input.required<MedicalDiagnosisItem>();
  readonly canAttach = input.required<boolean>();
  readonly canOpen = input.required<boolean>();
  readonly canSeeOpenings = input.required<boolean>();
  /** Hide a file from the guardian and show it again. */
  readonly canHide = input.required<boolean>();
  readonly attached = output<AttachedFile>();
  readonly changed = output<MedicalDiagnosisItem>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  /** The id of the file being read. */
  protected readonly opening = signal<string | null>(null);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);

  protected attach(): void {
    this.dialog
      .open<AttachFileDialog, string, AttachFileResult>(AttachFileDialog, {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        // A click outside must not lose what was chosen.
        disableClose: true,
        data: this.record().id,
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) this.outdated.emit(result.error);
        else this.attached.emit(result);
      });
  }

  protected open(file: MedicalFile): void {
    this.opening.set(file.id);
    this.error.set(null);
    this.api.medicalFile(file.id).subscribe({
      next: (blob) => {
        this.opening.set(null);
        saveAs(this.document, blob, file.fileName);
      },
      error: (e: ApiError) => {
        this.opening.set(null);
        // The error body of a file request is not read as JSON, so its code is lost: go by the status.
        this.error.set(
          e.status === 404 ? 'diagnosis.errors.medical_files.not_found' : diagnosisErrorKey(e),
        );
      },
    });
  }

  protected visibilityChanged(file: MedicalFile, isHiddenFromGuardian: boolean): void {
    const record = this.record();
    this.changed.emit({
      ...record,
      files:
        record.files?.map((f) => (f.id === file.id ? { ...f, isHiddenFromGuardian } : f)) ?? null,
    });
  }

  protected showOpenings(file: MedicalFile): void {
    this.dialog.open<FileOpeningsDialog, FileOpeningsData>(FileOpeningsDialog, {
      ...FILE_OPENINGS_DIALOG,
      data: {
        fileName: file.fileName,
        load: () => this.api.medicalFileOpenings(file.id),
        errorKey: diagnosisErrorKey,
      },
    });
  }
}
