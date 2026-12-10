import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';

/** Frame for the pages used before signing in (redesign option A): navy brand panel with the school logo and a
 * gold edge, and a white card with a navy top edge. */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, TranslocoPipe, MatButton, MatIcon],
  template: `
    <div class="page">
      <section class="brand" aria-hidden="true">
        <img class="logo" src="brand/logo-horizontal-white.png" alt="" />
        <div class="pitch">
          <span class="bar"></span>
          <span class="tagline">{{ 'app.tagline' | transloco }}</span>
          <span class="description">{{ 'app.description' | transloco }}</span>
        </div>
        <span class="product">{{ 'app.poweredBy' | transloco }}</span>
      </section>
      <main class="panel">
        <div class="card">
          <button matButton="outlined" type="button" class="lang" (click)="language.toggle()">
            <mat-icon svgIcon="language" />
            {{ 'layout.switchLanguage' | transloco }}
          </button>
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
      background: var(--color-bg);
    }
    .brand {
      flex: 1 1 360px;
      display: flex;
      flex-direction: column;
      gap: 24px;
      padding: 56px;
      background: var(--color-nav);
      color: #fff;
      border-inline-end: 6px solid var(--color-gold);
    }
    .logo {
      display: block;
      block-size: 88px;
      inline-size: auto;
      max-inline-size: 100%;
      align-self: flex-start;
    }
    .pitch {
      margin-block-start: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-inline-size: 32rem;
    }
    .bar {
      inline-size: 56px;
      block-size: 4px;
      border-radius: 2px;
      background: var(--color-gold);
    }
    .tagline {
      font-size: 38px;
      line-height: 1.35;
      font-weight: 700;
    }
    .description {
      font-size: 18px;
      line-height: 1.8;
      color: var(--color-nav-text);
    }
    .product {
      font-size: 14px;
      color: var(--color-nav-section);
    }
    .panel {
      flex: 1 1 420px;
      display: flex;
      flex-direction: column;
      padding: 40px 24px;
    }
    /* Language switch sits in the card's top end corner, beside the page title. */
    .lang {
      position: absolute;
      inset-block-start: 28px;
      inset-inline-end: 28px;
      --mat-button-outlined-container-height: 36px;
      --mat-button-outlined-label-text-color: var(--color-text);
    }
    .card {
      position: relative;
      align-self: center;
      inline-size: min(100%, 440px);
      margin-block: auto;
      padding: 32px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-block-start: 4px solid var(--color-primary);
      border-radius: var(--radius-md);
    }
    @media (max-width: 760px) {
      .page {
        flex-direction: column;
        flex-wrap: nowrap;
      }
      .panel {
        flex: 1 1 auto;
        padding: 24px 16px;
      }
      .brand {
        flex: none;
        flex-direction: row;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
        border-inline-end: 0;
        border-block-end: 4px solid var(--color-gold);
      }
      .logo {
        block-size: 44px;
      }
      .pitch,
      .product {
        display: none;
      }
      .card {
        padding: 24px 20px;
      }
    }
  `,
})
export class AuthLayout {
  protected readonly language = inject(LanguageService);
}
