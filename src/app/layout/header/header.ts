import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '@core';

/**
 * White top bar. The branch switcher (W3) and the user menu (W1) take their place in `.top-end`; for now
 * it holds the language toggle.
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon],
  template: `
    <header class="top">
      <a class="skip" href="#main-content">{{ 'layout.skipToContent' | transloco }}</a>
      <span class="top-sp"></span>
      <div class="top-end">
        <button matButton type="button" class="lang" (click)="language.toggle()">
          <mat-icon svgIcon="language" />
          {{ 'layout.switchLanguage' | transloco }}
        </button>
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
    .lang {
      --mat-button-text-label-text-color: var(--color-text-secondary);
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
