import { HttpClient } from '@angular/common/http';
import {
  EnvironmentProviders,
  Injectable,
  computed,
  effect,
  inject,
  provideAppInitializer,
  signal,
  untracked,
} from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { BranchContextService } from '../branch/branch-context.service';
import { APP_CONFIG } from '../config/app-config';
import { silentErrors } from '../http/http-context';
import { LanguageService } from '../i18n/language.service';

export type CalendarSystem = 'gregorian' | 'hijri';
export type DateFormat = 'dd/MM/yyyy' | 'yyyy-MM-dd' | 'MM/dd/yyyy';
export type WeekStartDay = 'saturday' | 'sunday' | 'monday';

/** The shell's settings for the active scope (`GET configuration/settings/effective`). */
export interface ShellSettings {
  'localization.defaultLanguage': string;
  'localization.timeZone': string;
  'localization.dateFormat': DateFormat;
  'localization.calendar': CalendarSystem;
  'localization.weekStartDay': WeekStartDay;
  /** Whether lists mark the entries nobody reviewed yet. */
  'catalog.showReviewBadges': boolean;
}

const DEFAULTS: ShellSettings = {
  'localization.defaultLanguage': 'ar',
  'localization.timeZone': 'Asia/Riyadh',
  'localization.dateFormat': 'dd/MM/yyyy',
  'localization.calendar': 'gregorian',
  'localization.weekStartDay': 'sunday',
  'catalog.showReviewBadges': true,
};

/**
 * Time zone, date format, calendar and week start for the organization and the active branch, so every date in the app
 * is shown the way the scope is configured (BR-009…011). Reloads after sign-in and on every branch switch; the
 * settings page calls `reload()` after a save. Before sign-in it reads the organization's default language once and
 * applies it when the browser has no language yet (decision D1). A failed load keeps the defaults.
 */
@Injectable({ providedIn: 'root' })
export class EffectiveSettingsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/configuration/settings`;
  private readonly auth = inject(AuthService);
  private readonly branches = inject(BranchContextService);
  private readonly language = inject(LanguageService);

  private readonly values = signal<ShellSettings>(DEFAULTS);

  readonly timeZone = computed(() => this.values()['localization.timeZone']);
  readonly dateFormat = computed(() => this.values()['localization.dateFormat']);
  readonly calendar = computed(() => this.values()['localization.calendar']);
  readonly weekStart = computed(() => this.values()['localization.weekStartDay']);
  readonly showReviewBadges = computed(() => this.values()['catalog.showReviewBadges']);
  readonly defaultLanguage = computed(() => this.values()['localization.defaultLanguage']);

  constructor() {
    effect(() => {
      const signedIn = this.auth.permissions().size > 0;
      this.branches.activeBranchId();
      if (signedIn) {
        untracked(() => this.reload());
      } else if (!this.auth.isAuthenticated()) {
        untracked(() => this.values.set(DEFAULTS));
      }
    });
  }

  reload(): void {
    this.http
      .get<Partial<ShellSettings>>(`${this.base}/effective`, { context: silentErrors() })
      .subscribe({ next: (v) => this.values.set({ ...DEFAULTS, ...v }), error: () => undefined });
  }

  /** Start-up, before sign-in: the organization's default language for a first visit. Never throws. */
  loadPublic(): Promise<unknown> {
    if (this.language.hasStoredChoice()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.http
        .get<Partial<ShellSettings>>(`${this.base}/public`, { context: silentErrors() })
        .subscribe({
          next: (v) => {
            const code = v['localization.defaultLanguage'];
            resolve(code ? this.language.applyDefault(code) : undefined);
          },
          error: () => resolve(undefined),
        });
    });
  }
}

/** Creates the service at start-up (so it follows sign-in and branch switches) and applies the default
 * language without holding the first render. */
export function provideEffectiveSettings(): EnvironmentProviders {
  return provideAppInitializer(() => {
    void inject(EffectiveSettingsService).loadPublic();
  });
}
