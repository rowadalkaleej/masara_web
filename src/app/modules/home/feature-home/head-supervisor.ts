import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CountTextPipe, LoadFailed, Loaded, LocalNamePipe } from '@shared';
import { HomeApi } from '../data-access/home.api';
import { OverviewBranch } from '../data-access/models';

/** The page of the Head Supervisor: every branch, the one with the most students waiting first, which opens its overview, and what waits in the catalog. */
@Component({
  selector: 'app-head-supervisor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'has-gap' },
  imports: [CountTextPipe, LoadFailed, LocalNamePipe, MatIcon, RouterLink, TranslocoPipe],
  template: `
    <section class="card flush branches">
      <header class="hd">
        <h2>{{ 'home.main.branches' | transloco }}</h2>
      </header>
      @for (b of branches(); track b.branchId) {
        <a class="line" [routerLink]="['/iep/overview', b.branchId]">
          <span>
            @if (b.longestWaitDays === null) {
              {{
                'home.branchLines.line'
                  | transloco
                    : {
                        branch: (b | localName),
                        waiting: (b.waitingForDecision | countText: 'home.branchLines.waiting'),
                      }
              }}
            } @else {
              {{
                'home.branchLines.' + (b.longestWaitDays ? 'withOldest' : 'withOldestToday')
                  | transloco
                    : {
                        branch: (b | localName),
                        waiting: (b.waitingForDecision | countText: 'home.branchLines.waiting'),
                        oldest: (b.longestWaitDays | countText: 'home.branchLines.oldest'),
                      }
              }}
            }
          </span>
          <mat-icon svgIcon="chevron_left" class="flip" aria-hidden="true" />
        </a>
      } @empty {
        @if (failed()) {
          <div class="failed"><app-load-failed (retry)="retry.emit()" /></div>
        } @else {
          <p class="muted">{{ 'home.empty.branches' | transloco }}</p>
        }
      }
    </section>
    @if (catalog.value(); as c) {
      @if (c.ownText !== 0 || c.notReviewed !== 0) {
        <section class="card flush catalog">
          <header class="hd">
            <h2>{{ 'home.catalogWork.title' | transloco }}</h2>
          </header>
          @if (c.ownText) {
            <a class="line" routerLink="/catalog/own-text">
              {{ c.ownText | countText: 'home.catalogWork.ownText' }}
              <mat-icon svgIcon="chevron_left" class="flip" aria-hidden="true" />
            </a>
          }
          @if (c.notReviewed) {
            <a class="line" routerLink="/catalog">
              {{ c.notReviewed | countText: 'home.catalogWork.notReviewed' }}
              <mat-icon svgIcon="chevron_left" class="flip" aria-hidden="true" />
            </a>
          }
          @if (c.ownText === null || c.notReviewed === null) {
            <div class="failed">
              <app-load-failed textKey="home.failed.catalog" (retry)="catalog.reload()" />
            </div>
          }
        </section>
      }
    }
  `,
  styleUrl: './home.css',
  styles: `
    :host {
      display: grid;
      gap: 16px;
      margin-block-end: 16px;
    }
    .line {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      min-block-size: 48px;
      padding-block: 8px;
      padding-inline: 16px;
      border-block-start: 1px solid var(--color-border);
      color: var(--color-text);
      font-size: 16px;
      text-decoration: none;
    }
    .hd + .line {
      border-block-start: 0;
    }
    .line:hover {
      background: var(--color-surface-muted);
    }
    mat-icon {
      flex: none;
      color: var(--color-text-secondary);
    }
    :host-context([dir='ltr']) .flip {
      transform: scaleX(-1);
    }
    .muted,
    .failed {
      margin: 0;
      padding: 16px;
    }
  `,
})
export class HeadSupervisor {
  private readonly api = inject(HomeApi);

  readonly branches = input.required<readonly OverviewBranch[]>();
  /** They could not be read. */
  readonly failed = input(false);
  readonly retry = output<void>();

  protected readonly catalog = Loaded.now(() => this.api.catalogWork());
}
