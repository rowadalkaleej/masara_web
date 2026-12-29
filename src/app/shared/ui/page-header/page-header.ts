import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Solid navy title bar (redesign option A): page title, optional subtitle, and end-aligned actions
 * (`<div actions>…</div>`); a filled action turns gold. The bar is attached under the top bar, full width and
 * square (design rules §1), by cancelling the page padding the shell (or module layout) sets. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ph">
      <div>
        <h1>
          <bdi>{{ title() }}</bdi>
        </h1>
        @if (subtitle()) {
          <p>
            <bdi>{{ subtitle() }}</bdi>
          </p>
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
      margin-block: calc(-1 * var(--page-pad-block-start, 0px)) 16px;
      margin-inline: calc(-1 * var(--page-pad-inline, 0px));
      padding-block: 16px;
      padding-inline: var(--page-pad-inline, 24px);
      border-radius: 0;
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
      --mat-button-outlined-disabled-label-text-color: rgb(255 255 255 / 70%);
      --mat-button-outlined-disabled-outline-color: rgb(255 255 255 / 35%);
      --mat-button-text-disabled-label-text-color: rgb(255 255 255 / 70%);
      --mat-button-filled-disabled-container-color: rgb(255 255 255 / 14%);
      --mat-button-filled-disabled-label-text-color: rgb(255 255 255 / 70%);
      --mat-icon-button-disabled-icon-color: rgb(255 255 255 / 70%);
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
