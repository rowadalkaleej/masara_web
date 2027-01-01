import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ChildAbovePipe,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  TextLangDirective,
  Sentence,
} from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { GuardianIepPage } from '../data-access/guardian-models';
import { MyChildIepApi } from '../data-access/my-child-iep.api';
import { IepStudentLinePipe, IepStudentNamePipe } from '../ui/iep-ui';
import { MyIepView } from './my-iep-view';
import { MyReports } from './my-reports';

const NO_TERM = 'iep.guardian_terms.not_found';

/**
 * The IEPs of a child, for their guardian, by term. The API leaves out what a Supervisor did not confirm, and nothing here says
 * that something is missing: the page is the same when there is no IEP, and when there is one that the guardian is not shown.
 */
@Component({
  selector: 'app-my-iep-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    ChildAbovePipe,
    IepStudentLinePipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MyIepView,
    MyReports,
    PageHeader,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let p = page();
    <app-page-header
      [title]="'iep.myIep.title' | transloco"
      [subtitle]="p ? (p.student | iepStudentLine) : ''"
      [above]="studentId() | childAbove: (p ? (p.student | iepStudentName) : null)"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      @if (term()) {
        <a matButton="outlined" [routerLink]="[]">{{ 'iep.myIep.toCurrentTerm' | transloco }}</a>
      }
    }
    @if (p && p.terms.length > 1) {
      <nav class="card terms" [attr.aria-label]="'iep.myIep.chooseTerm' | transloco">
        <p aria-hidden="true">{{ 'iep.myIep.chooseTerm' | transloco }}</p>
        <ul>
          @for (t of p.terms; track t.id) {
            <li>
              <a
                [routerLink]="[]"
                [queryParams]="t.isCurrent ? {} : { term: t.id }"
                [attr.aria-current]="t.id === chosen()?.id ? 'true' : null"
              >
                <bdi>{{ t | localName }}</bdi>
                @if (t.isCurrent) {
                  <span>({{ 'iep.myIep.currentTerm' | transloco }})</span>
                }
              </a>
            </li>
          }
        </ul>
      </nav>
    }
    <app-my-reports [studentId]="studentId()" [canAsk]="false" />
    <!-- Always there, so that a screen reader says what another term brought. -->
    <div role="status">
      @if (!loading() && p) {
        @if (!p.ieps.length) {
          <p class="card empty">
            <app-sentence
              [key]="p.terms.length > 1 ? 'iep.myIep.emptyTerm' : 'iep.myIep.empty'"
              [params]="{ term: (chosen() | localName) }"
            />
          </p>
        } @else if (chosen() && !chosen()?.isCurrent) {
          <p class="card">
            <app-sentence key="iep.myIep.asItIsNow" [params]="{ term: (chosen() | localName) }" />
          </p>
        } @else if (p.terms.length > 1) {
          <p class="cdk-visually-hidden">
            <bdi>{{ chosen() | localName }}</bdi>
          </p>
        }
      }
    </div>
    @if (loading()) {
      <app-skeleton kind="form" />
    } @else if (p) {
      @if (p.ieps.length) {
        <p class="intro">{{ 'iep.myIep.intro' | transloco }}</p>
      }
      @for (iep of p.ieps; track iep.id) {
        @if (p.ieps.length === 1) {
          <app-my-iep-view [iep]="iep" [studentId]="p.student.id" [termId]="p.termId" />
        } @else {
          <details #folded [open]="$first" (toggle)="folded.open && open(iep.id)">
            <summary>
              {{ 'iep.title' | transloco }}: <bdi>{{ iep.startDate | appDate }}</bdi> –
              <bdi>{{ iep.endedOn ?? iep.endDate | appDate }}</bdi>
              ({{ 'iep.statuses.' + iep.status | transloco }})
            </summary>
            <app-my-iep-view
              [iep]="iep"
              [studentId]="p.student.id"
              [termId]="p.termId"
              [isOpen]="$first || opened().has(iep.id)"
            />
          </details>
        }
      }
    } @else if (failed()) {
      <app-load-failed (retry)="again.next()" />
    }
  `,
  styles: `
    p {
      margin: 0;
    }
    app-my-reports {
      display: block;
    }
    app-my-reports:not(:empty),
    .terms,
    [role='status'] > p,
    .intro {
      margin-block-end: 16px;
    }
    .terms p {
      margin-block-end: 8px;
      font-weight: 500;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li a {
      display: block;
      padding: 8px 12px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      line-height: 24px;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    /* The underline says it too, without colour. */
    li a[aria-current] {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: #fff;
      font-weight: 700;
      text-decoration: underline;
    }
    details + details {
      margin-block-start: 16px;
    }
    summary {
      padding-block: 12px;
      font-weight: 700;
      color: var(--color-primary-ink);
      cursor: pointer;
    }
  `,
})
export class MyIepPage {
  private readonly api = inject(MyChildIepApi);

  readonly studentId = input.required<string>();
  /** `?term=`: an earlier term. Without it the page is of the current one. */
  readonly term = input<string>();

  /** Kept while another term is read, so that the choice stays in place. */
  protected readonly page = signal<GuardianIepPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);
  protected readonly again = new Subject<void>();
  /** The ids of the folded IEPs that were opened. */
  protected readonly opened = signal<ReadonlySet<string>>(new Set());

  protected readonly chosen = computed(() => {
    const terms = this.page()?.terms ?? [];
    const id = this.term();
    return terms.find((t) => (id ? t.id === id : t.isCurrent)) ?? null;
  });
  private readonly address = computed(() => ({
    studentId: this.studentId(),
    term: this.term() ?? null,
  }));

  protected open(iepId: string): void {
    this.opened.update((ids) => new Set(ids).add(iepId));
  }

  constructor() {
    merge(toObservable(this.address), this.again)
      .pipe(
        switchMap(() => {
          const { studentId, term } = this.address();
          if (this.page()?.student.id !== studentId) this.page.set(null);
          this.loading.set(true);
          this.failed.set(false);
          this.error.set(null);
          return this.api.page(studentId, term).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              this.page.set(null);
              // A term in the address that is no id at all is refused as 400.
              if (e.code === NO_TERM || (term && e.status === 400)) {
                this.error.set('iep.errors.guardian_terms.not_found');
              } else if (e.status === 404) this.error.set('iep.myIep.notFound');
              else this.failed.set(true);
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
}
