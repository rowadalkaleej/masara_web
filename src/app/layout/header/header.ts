import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { LanguageService } from '@core';

/**
 * White top bar. The branch switcher (W3) and the user menu (W1) take their place in `.top-end`; for now
 * it holds the language toggle.
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, ButtonModule],
  template: `
    <header class="top">
      <a class="skip" href="#main-content">{{ 'layout.skipToContent' | transloco }}</a>
      <span class="top-sp"></span>
      <div class="top-end">
        <p-button
          [text]="true"
          severity="secondary"
          icon="pi pi-globe"
          [label]="'layout.switchLanguage' | transloco"
          (onClick)="language.toggle()"
        />
      </div>
    </header>
  `,
  styles: `
    .top {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      min-block-size: 56px;
      padding-block: 6px;
      padding-inline: 20px;
      background: var(--color-surface);
      border-block-end: 1px solid var(--color-border-strong);
    }
    .top-sp {
      flex: 1 1 0;
    }
    .top-end {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .skip {
      position: absolute;
      inset-inline-start: -9999px;
    }
    .skip:focus {
      position: static;
    }
  `,
})
export class Header {
  protected readonly language = inject(LanguageService);
}
