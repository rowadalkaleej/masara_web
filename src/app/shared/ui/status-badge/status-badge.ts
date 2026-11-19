import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export type Status = 'active' | 'inactive' | 'failed' | 'current';

/** Pill with a dot, as in the prototype: Active (green), Inactive (grey), Failed (red), Current (navy). */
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
      gap: 6px;
      block-size: 24px;
      padding-inline: 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .badge::before {
      content: '';
      inline-size: 6px;
      block-size: 6px;
      border-radius: 50%;
      background: currentColor;
    }
    .badge-active {
      background: var(--color-success-soft);
      color: var(--color-success);
    }
    .badge-inactive {
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
    }
    .badge-failed {
      background: var(--color-danger-soft);
      color: var(--color-danger);
    }
    .badge-current {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }
  `,
})
export class StatusBadge {
  readonly status = input.required<Status>();
}
