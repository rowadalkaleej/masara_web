import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export type Status = 'active' | 'inactive' | 'failed' | 'current';

/** Solid label (redesign option A): Active (green), Inactive (grey), Failed (red), Current (navy). */
@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `<span class="badge" [class]="'badge badge-' + status()">{{
    'status.' + status() | transloco
  }}</span>`,
  styles: `
    .badge {
      display: inline-flex;
      align-items: center;
      block-size: 24px;
      padding-inline: 10px;
      border-radius: 4px;
      font-size: 13px;
      font-weight: 500;
      white-space: nowrap;
      color: #fff;
    }
    .badge-active {
      background: var(--color-success);
    }
    .badge-inactive {
      background: #6b7785;
    }
    .badge-failed {
      background: var(--color-danger);
    }
    .badge-current {
      background: var(--color-primary);
    }
  `,
})
export class StatusBadge {
  readonly status = input.required<Status>();
}
