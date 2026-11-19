import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Page title, optional subtitle, and right-aligned actions (`<div actions>…</div>`), as in the prototype. */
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
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-block-end: 14px;
    }
    h1 {
      margin: 0;
      font-size: 20px;
      line-height: 1.3;
      font-weight: 700;
    }
    p {
      margin-block: 4px 0;
      font-size: 13px;
      color: var(--color-text-muted);
    }
    .ph-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
