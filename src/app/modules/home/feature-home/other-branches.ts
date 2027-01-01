import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AuthService, openAgain } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CountTextPipe, LocalNamePipe, Sentence } from '@shared';
import { OverviewBranch } from '../data-access/models';

/** A line for each other branch of a Supervisor, with what waits there. A tap works in that one, as the switcher does. */
@Component({
  selector: 'app-other-branches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountTextPipe, LocalNamePipe, MatIcon, TranslocoPipe, Sentence],
  template: `
    <section class="card flush">
      <header class="hd">
        <h2>{{ 'home.otherBranches.title' | transloco }}</h2>
      </header>
      @for (b of branches(); track b.branchId) {
        <button type="button" (click)="switchTo(b.branchId)">
          <mat-icon svgIcon="apartment" aria-hidden="true" />
          <span
            ><app-sentence
              key="home.otherBranches.line"
              [params]="{
                branch: (b | localName),
                waiting: (b.waitingForDecision | countText: 'home.otherBranches'),
              }"
          /></span>
        </button>
      }
    </section>
  `,
  styleUrl: './home.css',
  styles: `
    button {
      display: flex;
      align-items: center;
      gap: 12px;
      inline-size: 100%;
      min-block-size: 48px;
      padding-block: 8px;
      padding-inline: 16px;
      border: 0;
      border-block-start: 1px solid var(--color-border);
      background: none;
      color: var(--color-text);
      font: inherit;
      font-size: 16px;
      text-align: start;
      cursor: pointer;
    }
    .hd + button {
      border-block-start: 0;
    }
    button:hover {
      background: var(--color-surface-muted);
    }
    mat-icon {
      flex: none;
      color: var(--color-primary);
    }
  `,
})
export class OtherBranches {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly branches = input.required<readonly OverviewBranch[]>();

  protected async switchTo(branchId: string): Promise<void> {
    if (await this.auth.switchBranch(branchId)) await openAgain(this.router);
  }
}
