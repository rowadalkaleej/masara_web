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
    .tagline {
      margin-block-start: auto;
      max-inline-size: 30rem;
      font-size: 38px;
      line-height: 1.35;
      font-weight: 700;
    }
    .product {
      font-size: 14px;
      color: var(--color-nav-section);
    }
    .panel {
      flex: 1 1 420px;
      display: flex;
      flex-direction: column;
      padding: 16px 24px;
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
      inline-size: min(100%, 440px);
      margin-block: auto;
      padding: 32px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-block-start: 4px solid var(--color-primary);
      border-radius: var(--radius-md);
    }
    @media (max-width: 760px) {
      .brand {
        flex-basis: 100%;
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
      .tagline,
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
