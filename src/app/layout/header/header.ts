import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <header class="header">
      <span class="brand">{{ 'app.name' | transloco }}</span>
      <button type="button" class="lang-toggle" (click)="language.toggle()">
        {{ 'layout.switchLanguage' | transloco }}
      </button>
    </header>
  `,
  styles: `
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-inline: 1.5rem;
      block-size: 3.5rem;
      background: var(--color-surface);
      border-block-end: 1px solid var(--color-border);
    }
    .brand {
      font-weight: 600;
    }
    .lang-toggle {
      font: inherit;
      padding-block: 0.25rem;
      padding-inline: 0.75rem;
      border: 1px solid var(--color-border);
      border-radius: 0.375rem;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }
  `,
})
export class Header {
  protected readonly language = inject(LanguageService);
}
