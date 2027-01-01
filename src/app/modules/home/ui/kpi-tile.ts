import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/** A number tile of the dashboard: icon, label, the number under it, a one-line hint. `action` marks the tile
 * of work waiting for the user (gold edge, design rules §6). Its texts are paragraphs: a screen reader reads those of `span`s
 * beside each other as one word. */
@Component({
  selector: 'app-kpi-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon],
  template: `
    <span class="ic" [class.gold]="action()" aria-hidden="true"
      ><mat-icon [svgIcon]="icon()"
    /></span>
    <div class="text">
      <p class="label">{{ label() }}</p>
      <p class="value">{{ value() }}</p>
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 16px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
    }
    :host(.action) {
      box-shadow: inset 0 3px 0 var(--color-gold);
    }
    .ic {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: 44px;
      block-size: 44px;
      border-radius: var(--radius-md);
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }
    .ic.gold {
      background: var(--color-gold-soft);
      color: var(--color-gold-ink);
    }
    .text {
      display: flex;
      flex-direction: column;
      min-inline-size: 0;
    }
    p {
      margin: 0;
    }
    .label {
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    .value {
      margin-block-start: 4px;
      font-size: 30px;
      line-height: 34px;
      font-weight: 700;
      color: var(--color-primary-ink);
      font-variant-numeric: tabular-nums;
    }
    .hint {
      font-size: 12px;
      color: var(--color-text-muted);
    }
  `,
  host: { '[class.action]': 'action()' },
})
export class KpiTile {
  readonly icon = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>();
  readonly action = input(false);
}
