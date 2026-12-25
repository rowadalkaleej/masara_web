import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormGroupDirective,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { AppDatePipe, FormField, LoadFailed, Tag, applyDefinitionErrors } from '@shared';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { GuardianUpload, REPORT_UPLOAD_ACCEPT } from '../data-access/models';
import { guardianErrorKey, reportUploadError } from '../ui/diagnosis-ui';

/**
 * On a child's page in the parent area: the guardian sends the school a medical report, and sees what they sent and
 * whether it was accepted. Nothing at all for a student who is not their child. Shown outside this module's routes, so
 * it provides its own translations.
 */
@Component({
  selector: 'app-my-uploads-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    FormField,
    LoadFailed,
    MatButton,
    MatIcon,
    Tag,
  ],
  providers: [provideTranslocoScope('diagnosis')],
  template: `
    @if (uploads() || failed()) {
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.myUploads.title' | transloco }}</h2>
        @if (uploads(); as list) {
          <p class="intro">{{ 'diagnosis.myUploads.intro' | transloco }}</p>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <form [formGroup]="form" (ngSubmit)="send()" novalidate>
            <app-form-field
              [label]="'diagnosis.myUploads.file' | transloco"
              for="my-upload-file"
              [required]="true"
              [hint]="'diagnosis.myUploads.hint' | transloco"
              [control]="form.controls.file"
            >
              <div class="picker">
                <button
                  matButton="outlined"
                  type="button"
                  [disabled]="sending()"
                  (click)="fileInput.click()"
                >
                  <mat-icon svgIcon="upload_file" /> {{ 'diagnosis.files.choose' | transloco }}
                </button>
                <bdi>{{ form.controls.file.value?.name }}</bdi>
                <input
                  #fileInput
                  id="my-upload-file"
                  class="cdk-visually-hidden"
                  type="file"
                  tabindex="-1"
                  [accept]="accept"
                  (change)="pick(fileInput)"
                />
              </div>
            </app-form-field>
            <div class="form-actions">
              <button matButton="filled" type="submit" [disabled]="sending()">
                {{ 'diagnosis.myUploads.send' | transloco }}
              </button>
            </div>
            <p class="muted" role="status">
              @if (sending()) {
                {{ 'diagnosis.myUploads.sending' | transloco }}
              }
            </p>
          </form>
          <h3>{{ 'diagnosis.myUploads.listTitle' | transloco }}</h3>
          <ul>
            @for (u of list; track u.id) {
              <li>
                <div class="file">
                  <bdi>{{ u.fileName }}</bdi>
                  <div class="muted">
                    {{ 'diagnosis.myUploads.sentOn' | transloco }}
                    <bdi>{{ u.uploadedAt | appDate }}</bdi>
                    @if (u.acceptedAt) {
                      · {{ 'diagnosis.myUploads.acceptedOn' | transloco }}
                      <bdi>{{ u.acceptedAt | appDate }}</bdi>
                    }
                  </div>
                </div>
                <app-tag [tone]="u.state === 'Accepted' ? 'success' : 'warning'">{{
                  'diagnosis.myUploads.states.' + u.state | transloco
                }}</app-tag>
              </li>
            } @empty {
              <li class="muted">{{ 'diagnosis.myUploads.empty' | transloco }}</li>
            }
          </ul>
        } @else {
          <app-load-failed (retry)="again.next()" />
        }
      </section>
    }
  `,
  styles: `
    .intro {
      margin: 0 0 16px;
    }
    .picker {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    form p {
      margin: 0;
    }
    h3 {
      margin: 16px 0 0;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
      font-size: 14px;
      font-weight: 700;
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
      flex: 1 1 12rem;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .file .muted {
      font-size: 13px;
    }
  `,
})
export class MyUploadsCard {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);
  private readonly formDirective = viewChild(FormGroupDirective);

  readonly studentId = input.required<string>();

  protected readonly accept = REPORT_UPLOAD_ACCEPT;
  protected readonly uploads = signal<GuardianUpload[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly again = new Subject<void>();
  protected readonly sending = signal(false);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    file: new FormControl<File | null>(null, [
      Validators.required,
      ({ value }) => {
        const code = value ? reportUploadError(value as File) : null;
        return code ? { api: { code } } : null;
      },
    ]),
  });

  constructor() {
    merge(toObservable(this.studentId), this.again)
      .pipe(
        map(() => this.studentId()),
        switchMap((id) => {
          this.uploads.set(null);
          this.failed.set(false);
          this.error.set(null);
          // A file chosen for one child must not be sent for another.
          this.clear();
          return this.api.myReportUploads(id).pipe(
            catchError((e: ApiError) => {
              this.failed.set(e.status !== 404);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((uploads) => this.uploads.set(uploads));
  }

  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Cleared so that choosing the same file again is noticed.
    input.value = '';
    if (!file) return;
    this.form.controls.file.setValue(file);
    this.form.controls.file.markAsTouched();
  }

  protected send(): void {
    this.form.markAllAsTouched();
    const { file } = this.form.getRawValue();
    if (this.form.invalid || !file || this.sending()) return;
    const id = this.studentId();
    this.sending.set(true);
    this.error.set(null);
    this.api.sendReportUpload(id, file).subscribe({
      next: (upload) => {
        this.sending.set(false);
        this.notifications.success('diagnosis.myUploads.sent');
        if (id !== this.studentId()) return;
        this.clear();
        this.uploads.update((uploads) => uploads && [upload, ...uploads]);
      },
      error: (e: ApiError) => {
        this.sending.set(false);
        if (id !== this.studentId()) return;
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : guardianErrorKey(e),
        );
      },
    });
  }

  private clear(): void {
    this.form.reset();
    this.formDirective()?.resetForm();
  }
}
