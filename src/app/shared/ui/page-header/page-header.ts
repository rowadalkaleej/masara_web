import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Solid navy title bar (redesign option A): page title, optional subtitle, and end-aligned actions
 * (`<div actions>…</div>`); a filled action turns gold. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ph">
      <div>
        <h1>{{ title() }}</h1>
        @if (subtitle()) {
          <p>{{ subtitle() }}</p>
        }
      </div>
      <div class="ph-actions"><ng-content select="[actions]" /></div>
    </header>
  `,
  styles: `
    .ph {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-block-end: 16px;
      padding-block: 16px;
      padding-inline: 20px;
      border-radius: var(--radius-md);
      background: var(--color-primary);
      color: #fff;
    }
    h1 {
      margin: 0;
      font-size: 22px;
      line-height: 1.35;
      font-weight: 700;
    }
    p {
      margin-block: 2px 0;
      font-size: 14px;
      color: #c9d3ec;
    }
    .ph-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      /* Buttons in the navy bar: filled = gold with navy text, others white on navy. */
      --mat-button-filled-container-color: var(--color-gold);
      --mat-button-filled-label-text-color: var(--color-primary-ink);
      --mat-button-outlined-label-text-color: #fff;
      --mat-button-outlined-outline-color: rgb(255 255 255 / 55%);
      --mat-button-text-label-text-color: #fff;
      --mat-button-tonal-container-color: rgb(255 255 255 / 14%);
      --mat-button-tonal-label-text-color: #fff;
      --mat-icon-button-icon-color: #fff;
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
