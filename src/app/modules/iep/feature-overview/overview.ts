import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded, Skeleton, TextLangDirective } from '@shared';
import { catchError, throwError } from 'rxjs';
import { iepErrorKey } from '../data-access/iep.store';
import { BranchOverview, OverviewKind } from '../data-access/overview-models';
import { OverviewApi } from '../data-access/overview.api';
import { IepCountPipe } from '../ui/count-text';
import { MasteryConfirming } from './mastery-confirming';
import { OverviewNothingWaits } from './overview-nothing-waits';
import { OverviewRowItem } from './overview-row';
import { OverviewSearch } from './overview-search';

const GROUPS = ['decisions', 'looks'] as const;

/**
 * The live view of the special education students of one branch: who waits for a decision, who is worth a look, and below them everybody
 * else. A Supervisor acts from it. Whoever only reads gets the same without a button. It is the home page of a Supervisor, and has an address
 * of its own.
 */
@Component({
  selector: 'app-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepCountPipe,
    LoadFailed,
    MatIcon,
    OverviewNothingWaits,
    OverviewRowItem,
    OverviewSearch,
    RouterLink,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
  ],
  providers: [MasteryConfirming],
  template: `
    @if (read.value(); as o) {
      @if (read.failed()) {
        <app-load-failed (retry)="read.reload()" />
      }
      @if (o.weekToApprove; as week) {
        <a
          class="card week"
          routerLink="/iep/class-schedule"
          [queryParams]="{ inBranch: o.branchId, week }"
        >
          <mat-icon svgIcon="calendar_view_week" aria-hidden="true" />
          {{ 'iep.overview.weekToApprove' | transloco }}
        </a>
      }
      <app-overview-search [branchId]="o.branchId" />
      @if (confirming.error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <section class="card">
        <h2 #heading tabindex="-1">
          @if (o.waitingForDecision || o.worthALook) {
            {{
              'iep.overview.numbers'
                | transloco
                  : {
                      decisions:
                        (o.waitingForDecision
                        | iepCount
                          : (o.canDecide
                              ? 'iep.overview.decisions'
                              : 'iep.overview.decisionsOfSupervisor')),
                      looks: (o.worthALook | iepCount: 'iep.overview.looks'),
                    }
            }}
          } @else {
            {{ 'iep.overview.nothing' | transloco }}
          }
        </h2>
        @if (o.kinds.length) {
          <div class="kinds" role="group" [attr.aria-label]="'iep.overview.kind' | transloco">
            @for (k of o.kinds; track k.kind) {
              <button
                type="button"
                [attr.aria-pressed]="kind() === k.kind"
                (click)="choose(k.kind)"
              >
                {{ 'iep.overview.kinds.' + k.kind | transloco }} <bdi>{{ k.students }}</bdi>
              </button>
            }
          </div>
        }
        @for (group of groups; track group) {
          @if (o[group].length) {
            <h3>
              {{
                'iep.overview.groups.' +
                  (group === 'decisions' && !o.canDecide ? 'decisionsOfSupervisor' : group)
                  | transloco
              }}
            </h3>
            @for (r of o[group]; track r.student.id) {
              <app-overview-row [student]="r.student" [reason]="r.reason" [branchId]="o.branchId" />
            }
          }
        }
      </section>
      @if (o.nothingWaits) {
        <section class="card">
          <h2>{{ o.nothingWaits | iepCount: 'iep.overview.nothingWaits' }}</h2>
          <app-overview-nothing-waits [branchId]="o.branchId" />
        </section>
      }
    } @else if (refused(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    } @else if (read.failed()) {
      <app-load-failed (retry)="read.reload()" />
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    app-overview-search {
      display: block;
      margin-block-end: 16px;
    }
    .week {
      margin-block-end: 16px;
    }
    h2 {
      margin: 0 0 12px;
      font-size: 20px;
      font-weight: 700;
      line-height: 1.5;
      color: var(--color-primary-ink);
    }
    h3 {
      margin: 24px 0 0;
      font-size: 16px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }
    .week {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--color-primary);
      font-size: 16px;
      font-weight: 500;
      text-decoration: none;
    }
    .kinds {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .kinds button {
      min-block-size: 44px;
      padding-inline: 16px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: 16px;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .kinds button[aria-pressed='true'] {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: #fff;
    }
    app-overview-row + app-overview-row {
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class Overview {
  private readonly api = inject(OverviewApi);
  private readonly injector = inject(Injector);
  protected readonly confirming = inject(MasteryConfirming);

  readonly branchId = input.required<string>();
  /** It was read. */
  readonly opened = output<BranchOverview>();
  /** A decision was taken here, so numbers elsewhere on the page are out of date. */
  readonly changed = output<void>();

  protected readonly groups = GROUPS;
  /** What the rows are narrowed by; null for all of them. */
  protected readonly kind = signal<OverviewKind | null>(null);
  /** Why this reader gets none. Trying again is of no use. */
  protected readonly refused = signal<string | null>(null);
  /** A decision was taken, and the row with its button can be gone in the next answer. */
  private focusesTitle = false;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** The rows that are shown stay while others are read, and when these cannot be. */
  protected readonly read: Loaded<BranchOverview> = new Loaded<BranchOverview>(
    () => {
      this.refused.set(null);
      return this.api.ofBranch(this.branchId(), this.kind()).pipe(
        catchError((e: ApiError) => {
          if (e.status === 403 || e.status === 404) {
            this.refused.set(iepErrorKey(e));
            this.read.value.set(null);
          }
          return throwError(() => e);
        }),
      );
    },
    (overview) => {
      this.opened.emit(overview);
      // The last one of the kind is gone, and its button with it.
      const kind = this.kind();
      if (kind && !overview.kinds.some((k) => k.kind === kind)) this.choose(kind);
      else if (this.focusesTitle) {
        this.focusesTitle = false;
        afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
      }
    },
    true,
  );

  constructor() {
    effect(() => {
      this.branchId();
      untracked(() => {
        this.kind.set(null);
        this.read.value.set(null);
        this.read.reload();
      });
    });
    effect(() => {
      if (!this.confirming.answers()) return;
      untracked(() => {
        this.focusesTitle = true;
        this.read.reload();
        this.changed.emit();
      });
    });
  }

  /** A second tap on the same one shows all again. */
  protected choose(kind: OverviewKind): void {
    this.kind.update((now) => (now === kind ? null : kind));
    this.read.reload();
  }
}
