import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ChildAbovePipe,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Tag,
  saveAs,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { GuardianDiagnosisPage, GuardianFile } from '../data-access/guardian-models';
import { MyChildDiagnosisApi } from '../data-access/my-child-diagnosis.api';
import { DX_STYLES, DxNamePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { MedicalDiagnosisDetails } from '../ui/medical-diagnosis-details';

/**
 * What the school holds about a child's diagnosis, for their guardian: the student information, the medical diagnoses
 * with their files, and the approved educational diagnoses. The API leaves out what is hidden or not approved, and
 * nothing here says that something is missing.
 */
@Component({
  selector: 'app-my-diagnosis-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    ChildAbovePipe,
    DxNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MedicalDiagnosisDetails,
    PageHeader,
    Tag,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.studentPage.title' | transloco"
      [subtitle]="page() ? (page()!.student | dxName) : ''"
      [above]="studentId() | childAbove: (page() ? (page()!.student | dxName) : null)"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (page(); as p) {
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.myDiagnosis.student' | transloco }}</h2>
        <dl class="fields">
          <dt>{{ 'diagnosis.student.title' | transloco }}</dt>
          <dd>
            <bdi>{{ p.student | dxName }}</bdi> · <bdi dir="ltr">{{ p.student.studentNumber }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.facts.noorCategory' | transloco }}</dt>
          <dd [attr.dir]="p.facts.noorCategory ? 'auto' : null">
            {{ p.facts.noorCategory || '—' }}
          </dd>
          <dt>{{ 'diagnosis.facts.disabilityCardNumber' | transloco }}</dt>
          <dd>
            <bdi dir="ltr">{{ p.facts.disabilityCardNumber || '—' }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.facts.disabilityCardExpiry' | transloco }}</dt>
          <dd>
            <bdi>{{ p.facts.disabilityCardExpiry | appDate }}</bdi>
          </dd>
        </dl>
      </section>

      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.educational.listTitle' | transloco }}</h2>
        <ul>
          @for (d of p.educationalDiagnoses; track d.id) {
            <li>
              <a [routerLink]="['/my-children', studentId(), 'diagnosis', d.id]">{{
                'diagnosis.educational.purposes.' + d.purpose | transloco
              }}</a>
              <div class="muted">
                {{ 'diagnosis.myDiagnosis.approvedOn' | transloco }}
                <bdi>{{ d.approvedAt | appDate }}</bdi>
              </div>
            </li>
          } @empty {
            <li class="muted">{{ 'diagnosis.myDiagnosis.noEducational' | transloco }}</li>
          }
        </ul>
      </section>

      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.medical.title' | transloco }}</h2>
        @for (r of p.medicalDiagnoses; track r.id) {
          <div class="record">
            <div class="head">
              <h3>
                <bdi>{{ r.diagnosis | localName }}</bdi>
              </h3>
              <app-tag [tone]="r.state === 'Current' ? 'success' : 'neutral'">{{
                'diagnosis.medical.states.' + r.state | transloco
              }}</app-tag>
            </div>
            <app-medical-diagnosis-details [record]="r">
              <dt>{{ 'diagnosis.myDiagnosis.enteredOn' | transloco }}</dt>
              <dd>
                <bdi>{{ r.enteredAt | appDate }}</bdi>
              </dd>
            </app-medical-diagnosis-details>
            @if (r.files.length) {
              <h4>{{ 'diagnosis.files.title' | transloco }}</h4>
              <ul>
                @for (f of r.files; track f.id) {
                  <li>
                    <button
                      matButton="outlined"
                      type="button"
                      class="file"
                      [appWaits]="opening() === f.id"
                      (click)="open(f)"
                    >
                      <mat-icon svgIcon="download" />
                      <span class="cdk-visually-hidden">{{
                        'diagnosis.files.download' | transloco
                      }}</span>
                      <bdi>{{ f.fileName }}</bdi>
                    </button>
                    <div class="muted">
                      {{ 'diagnosis.files.kinds.' + f.kind | transloco }} ·
                      <bdi>{{ f.attachedAt | appDate }}</bdi>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>
        } @empty {
          <p class="muted">{{ 'diagnosis.myDiagnosis.noMedical' | transloco }}</p>
        }
      </section>
    } @else if (loading()) {
      <app-skeleton kind="list" />
    } @else if (!error()) {
      <app-load-failed (retry)="again.next(null)" />
    }
  `,
  styles: [
    DX_STYLES,
    `
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        padding-block: 8px;
      }
      li + li {
        border-block-start: 1px solid var(--color-border);
      }
      li a {
        font-weight: 500;
      }
      p {
        margin: 0;
      }
      .record + .record {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-block-end: 12px;
      }
      h3,
      h4 {
        margin: 0;
        font-size: 14px;
        overflow-wrap: anywhere;
      }
      h3 {
        font-weight: 700;
      }
      h4 {
        margin-block-start: 12px;
        font-weight: 500;
        color: var(--color-text-secondary);
      }
      /* A long file name takes more lines, not more width than the phone has. */
      .file {
        block-size: auto;
        min-block-size: 40px;
        max-inline-size: 100%;
        white-space: normal;
        overflow-wrap: anywhere;
        text-align: start;
      }
      li .muted {
        font-size: 13px;
      }
    `,
  ],
})
export class MyDiagnosisPage {
  private readonly api = inject(MyChildDiagnosisApi);
  private readonly document = inject(DOCUMENT);

  readonly studentId = input.required<string>();
  protected readonly page = signal<GuardianDiagnosisPage | null>(null);
  protected readonly loading = signal(true);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);
  /** The id of the file being read. */
  protected readonly opening = signal<string | null>(null);
  /** Loads the page again. The value is the message to keep on it: why it was out of date. */
  protected readonly again = new Subject<string | null>();

  constructor() {
    merge(toObservable(this.studentId).pipe(map(() => null)), this.again)
      .pipe(
        switchMap((message) => {
          const id = this.studentId();
          if (this.page()?.student.id !== id) this.page.set(null);
          this.error.set(message);
          this.loading.set(true);
          return this.api.page(id).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              this.page.set(null);
              this.error.set(e.status === 404 ? 'diagnosis.myDiagnosis.notFound' : null);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        this.page.set(page);
      });
  }

  protected open(file: GuardianFile): void {
    this.opening.set(file.id);
    this.error.set(null);
    this.api.file(this.studentId(), file.id).subscribe({
      next: (blob) => {
        this.opening.set(null);
        saveAs(this.document, blob, file.fileName);
      },
      error: (e: ApiError) => {
        this.opening.set(null);
        // The school has hidden it since the page was read: show what is left.
        if (e.status === 404) this.again.next('diagnosis.errors.medical_files.not_found');
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
