import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CompanyBrandingService, LanguageService } from '@core';

/** Frame for the pages used before signing in: navy brand panel and a white card, as in the prototype. */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, TranslocoPipe, MatButton, MatIcon],
  template: `
    <div class="page">
      <section class="brand" aria-hidden="true">
        <span class="mark">
          @if (branding.logoUrl(); as logo) {
            <img [src]="logo" alt="" />
          } @else {
            <img src="brand/mark.png" alt="" />
          }
        </span>
        <span class="name">{{ branding.name() ?? ('app.name' | transloco) }}</span>
        <span class="tagline">{{ 'app.tagline' | transloco }}</span>
        <span class="product">{{ 'app.poweredBy' | transloco }}</span>
      </section>
      <main class="panel">
        <div class="top">
          <button matButton type="button" class="lang" (click)="language.toggle()">
            <mat-icon svgIcon="language" />
            {{ 'layout.switchLanguage' | transloco }}
          </button>
        </div>
        <div class="card">
          <router-outlet />
        </div>
      </main>
    </div>
  `,
  styles: `
    .page {
      display: flex;
      flex-wrap: wrap;
      min-block-size: 100vh;
    }
    .brand {
      flex: 1 1 320px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 6px;
      padding: 32px 40px;
      background: var(--color-nav);
      color: #fff;
    }
    .mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 96px;
      block-size: 96px;
      margin-block-end: 14px;
      border-radius: 16px;
      background: var(--color-primary-soft);
      color: var(--color-primary);
      overflow: hidden;
    }
    .mark img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: contain;
      background: #fff;
      padding: 6px;
      box-sizing: border-box;
    }
    .name {
      font-size: 26px;
      font-weight: 700;
    }
    .tagline {
      color: var(--color-nav-text);
    }
    .product {
      margin-block-start: 18px;
      font-size: 12px;
      color: var(--color-nav-section);
    }
    .panel {
      flex: 2 1 420px;
      display: flex;
      flex-direction: column;
      padding: 16px;
    }
    .top {
      display: flex;
      justify-content: flex-end;
    }
    .lang {
      --mat-button-text-label-text-color: var(--color-text-secondary);
    }
    .card {
      align-self: center;
      inline-size: min(100%, 400px);
      margin-block: auto;
      padding: 28px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-card);
    }
    @media (max-width: 760px) {
      .brand {
        flex-basis: 100%;
        flex-direction: row;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
      }
      .mark {
        margin: 0;
        inline-size: 44px;
        block-size: 44px;
      }
      .name {
        font-size: 18px;
      }
      .tagline,
      .product {
        display: none;
      }
    }
  `,
})
export class AuthLayout {
  protected readonly language = inject(LanguageService);
  protected readonly branding = inject(CompanyBrandingService);
}
