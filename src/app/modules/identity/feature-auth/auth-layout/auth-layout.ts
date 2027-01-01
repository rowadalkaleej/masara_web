import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';

/** Frame for the pages used before signing in (sign-in option S1, role dashboards): navy brand panel with the
 * school logo, the system name and who it serves, and a gold edge; the form sits directly on white (no card), with
 * the language switch at the top end and the school line at the bottom. No school figures before sign-in. */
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
          <ul class="audience">
            @for (a of audience; track a.key) {
              <li><mat-icon [svgIcon]="a.icon" />{{ a.key | transloco }}</li>
            }
          </ul>
        </div>
        <span class="product">{{ 'app.poweredBy' | transloco }}</span>
      </section>
      <main class="panel">
        <div class="top">
          <button
            matButton="outlined"
            type="button"
            class="lang"
            [attr.lang]="language.code() === 'ar' ? 'en' : 'ar'"
            (click)="language.toggle()"
          >
            <mat-icon svgIcon="language" />
            {{ 'layout.switchLanguage' | transloco }}
          </button>
        </div>
        <div class="form">
          <router-outlet />
        </div>
        <p class="school">{{ 'app.school' | transloco }}</p>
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
    .audience {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 24px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
      color: var(--color-nav-text);
    }
    .audience li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .product {
      font-size: 14px;
      color: var(--color-nav-section);
    }
    .panel {
      flex: 1 1 420px;
      display: flex;
      flex-direction: column;
      padding: 32px 56px;
      background: var(--color-surface);
    }
    .top {
      display: flex;
      justify-content: flex-end;
    }
    .lang {
      --mat-button-outlined-container-height: 36px;
      --mat-button-outlined-label-text-color: var(--color-text);
    }
    .form {
      inline-size: min(100%, 400px);
      margin-block: auto;
      padding-block: 32px;
    }
    .school {
      margin: 0;
      font-size: 12px;
      color: var(--color-text-muted);
    }
    @media (max-width: 760px) {
      .page {
        flex-direction: column;
        flex-wrap: nowrap;
      }
      .panel {
        flex: 1 1 auto;
        padding: 16px;
      }
      .form {
        padding-block: 16px;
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
    }
  `,
})
export class AuthLayout {
  protected readonly language = inject(LanguageService);
  protected readonly audience = [
    { key: 'app.audience.management', icon: 'apartment' },
    { key: 'app.audience.supervisors', icon: 'fact_check' },
    { key: 'app.audience.teachers', icon: 'co_present' },
    { key: 'app.audience.parents', icon: 'family_restroom' },
  ];
}
