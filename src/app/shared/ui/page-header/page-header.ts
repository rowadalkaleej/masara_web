import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <h1>{{ title() }}</h1>
      @if (subtitle()) {
        <p>{{ subtitle() }}</p>
      }
      <ng-content />
    </header>
  `,
  styles: `
    .page-header {
      margin-block-end: 1.5rem;
    }
    h1 {
      margin: 0;
      font-size: 1.5rem;
    }
    p {
      margin-block: 0.25rem 0;
      color: var(--color-text-muted);
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
