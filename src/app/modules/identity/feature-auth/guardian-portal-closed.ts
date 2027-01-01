import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, LanguageService } from '@core';
import { localText, WaitsDirective, TextLangDirective } from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { GuardianPortalNotice } from '../data-access/models';

/**
 * Says that the Guardian portal is closed for now, with the note of whoever closed it. The app leads here when the API refuses
 * the portal, signed in or not. Once it is open again, trying again goes on where the session was. Until then it waits in
 * the browser, so they can sign out here: the next person on this computer would be signed in as them.
 */
@Component({
  selector: 'app-guardian-portal-closed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, RouterLink, WaitsDirective, TextLangDirective],
  template: `
    <h1 #heading class="title" tabindex="-1">
      {{ 'identity.guardianPortalClosed.title' | transloco }}
    </h1>
    <p>{{ 'identity.guardianPortalClosed.message' | transloco }}</p>
    @if (note(); as text) {
      <p class="note">
        <strong>{{ 'identity.guardianPortalClosed.note' | transloco }}</strong>
        <bdi>{{ text }}</bdi>
      </p>
    }
    @if (auth.isAuthenticated()) {
      <a matButton="filled" routerLink="/">{{
        'identity.guardianPortalClosed.staffPortal' | transloco
      }}</a>
    } @else {
      <p class="muted">
        {{ 'identity.guardianPortalClosed.staff' | transloco }}
        <a routerLink="/auth/sign-in">{{ 'identity.guardianPortalClosed.signIn' | transloco }}</a>
      </p>
      <div class="actions">
        <button matButton="filled" type="button" [appWaits]="trying()" (click)="tryAgain()">
          {{ 'identity.guardianPortalClosed.tryAgain' | transloco }}
        </button>
        <button matButton type="button" [appWaits]="leaving()" (click)="signOut()">
          {{ 'layout.signOut' | transloco }}
        </button>
      </div>
    }
    <!-- Always there: a region that comes with its text is not read out. -->
    <p class="tried" role="status">
      @if (tried(); as key) {
        {{ key | transloco }}
      }
    </p>
  `,
  styles: `
    .title {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .title:focus {
      outline: none;
    }
    .note {
      display: grid;
      gap: 4px;
      padding: 12px 16px;
      border-radius: var(--radius-sm);
      background: var(--color-primary-soft);
      overflow-wrap: anywhere;
    }
    .note bdi {
      white-space: pre-line;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-start: 24px;
    }
    .tried {
      min-block-size: 1.5em;
    }
  `,
})
export class GuardianPortalClosed {
  private readonly api = inject(IdentityApi);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  protected readonly auth = inject(AuthService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly trying = signal(false);
  protected readonly leaving = signal(false);
  /** What came of trying again. */
  protected readonly tried = signal<string | null>(null);
  private readonly notice = signal<GuardianPortalNotice | null>(null);
  /** In the language of the reader, or in the other one when only that was typed. */
  protected readonly note = computed(() =>
    localText(this.language.code(), { ar: this.notice()?.noteAr, en: this.notice()?.noteEn }),
  );

  constructor() {
    // The page they were on is gone, and the focus with it.
    afterNextRender(() => this.heading().nativeElement.focus());
    this.load();
  }

  protected tryAgain(): void {
    this.tried.set(null);
    this.load(
      () => this.tried.set('identity.guardianPortalClosed.stillClosed'),
      () => this.tried.set('errors.unavailable'),
    );
  }

  protected async signOut(): Promise<void> {
    this.leaving.set(true);
    await this.auth.signOut();
  }

  private load(stillClosed?: () => void, failed?: () => void): void {
    this.trying.set(true);
    this.api.guardianPortalNotice().subscribe({
      next: (notice) => {
        this.notice.set(notice);
        this.trying.set(false);
        if (notice.isClosed) stillClosed?.();
        else void this.goOn();
      },
      // The page says the same without the note.
      error: () => {
        this.trying.set(false);
        failed?.();
      },
    });
  }

  private async goOn(): Promise<void> {
    if (!this.auth.isAuthenticated()) await this.auth.restore();
    await this.router.navigateByUrl('/');
  }
}
