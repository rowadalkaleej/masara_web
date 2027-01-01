import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, Tag, TextLangDirective } from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { EducationalDiagnosisSummary } from '../data-access/models';
import { DxNamePipe } from '../ui/diagnosis-ui';
import { EducationalStateTag } from '../ui/section-ui';

/**
 * The student's educational diagnoses, the newest first, each linking to its own page. Earlier ones stay as history, so
 * the approved one that counts now is marked.
 */
@Component({
  selector: 'app-educational-diagnoses-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    EducationalStateTag,
    LoadFailed,
    Tag,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.educational.listTitle' | transloco }}</h2>
      @if (diagnoses(); as list) {
        <ul>
          @for (d of list; track d.id) {
            <li>
              <a [routerLink]="['/diagnosis/educational-diagnoses', d.id]">
                {{ 'diagnosis.educational.purposes.' + d.purpose | transloco }} ·
                <bdi>{{ d.startedAt | appDate }}</bdi>
              </a>
              <app-educational-state [state]="d.state" />
              @if (d.state === 'Approved' && latestApprovedId()) {
                <app-tag>{{
                  (d.id === latestApprovedId()
                    ? 'diagnosis.educational.latestApproved'
                    : 'diagnosis.educational.earlierApproved'
                  ) | transloco
                }}</app-tag>
              }
              <span class="muted started">
                {{ 'diagnosis.educational.startedBy' | transloco }}
                <bdi>{{ d.startedBy | dxName }}</bdi>
              </span>
            </li>
          } @empty {
            <li class="muted">{{ 'diagnosis.educational.empty' | transloco }}</li>
          }
        </ul>
      } @else if (failed()) {
        <app-load-failed (retry)="reload()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
    li + li {
      margin-block-start: 12px;
      padding-block-start: 12px;
      border-block-start: 1px solid var(--color-border);
    }
    .started {
      flex-basis: 100%;
      font-size: 13px;
    }
  `,
})
export class EducationalDiagnosesCard {
  private readonly api = inject(DiagnosisApi);

  readonly studentId = input.required<string>();
  /** The one the student's category and degree come from. */
  readonly latestApprovedId = input.required<string | null>();
  /** Null until they are loaded. The page reads them too. */
  readonly diagnoses = signal<EducationalDiagnosisSummary[] | null>(null);
  protected readonly failed = signal(false);
  private readonly again = new Subject<void>();

  constructor() {
    merge(toObservable(this.studentId), this.again)
      .pipe(
        switchMap(() => {
          this.diagnoses.set(null);
          this.failed.set(false);
          return this.api.educationalDiagnoses(this.studentId()).pipe(
            catchError(() => {
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.diagnoses.set(list));
  }

  reload(): void {
    this.again.next();
  }
}
