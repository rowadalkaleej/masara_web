import { HttpClient } from '@angular/common/http';
import {
  EnvironmentProviders,
  Injectable,
  computed,
  inject,
  provideAppInitializer,
  signal,
} from '@angular/core';
import { APP_CONFIG } from '../config/app-config';
import { silentErrors } from '../http/http-context';
import { LanguageService } from '../i18n/language.service';

/** The company's public name and logo (decision D3): shown on the sign-in page and in the shell. */
export interface PublicCompany {
  code: string;
  nameAr: string;
  nameEn: string;
  /** Null without a logo; changes with every upload, so it doubles as the image's cache-buster. */
  logoVersion: string | null;
}

/**
 * Loads the public company profile once at start (no sign-in needed) and exposes the name in the current
 * language and the logo URL. The company profile page calls `apply` after a save, so the header and
 * sidebar change without a reload. A failed load keeps the app's own name and mark.
 */
@Injectable({ providedIn: 'root' })
export class CompanyBrandingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(APP_CONFIG).apiBaseUrl;
  private readonly language = inject(LanguageService);

  private readonly company = signal<PublicCompany | null>(null);

  /** The company name in the current language, or null until loaded. */
  readonly name = computed(() => {
    const c = this.company();
    if (!c) {
      return null;
    }
    return this.language.code() === 'ar' ? c.nameAr : c.nameEn;
  });

  readonly logoUrl = computed(() => {
    const version = this.company()?.logoVersion;
    return version
      ? `${this.baseUrl}/v1/organization/company/logo?v=${encodeURIComponent(version)}`
      : null;
  });

  load(): Promise<void> {
    return new Promise((resolve) => {
      this.http
        .get<PublicCompany>(`${this.baseUrl}/v1/organization/company/public`, {
          context: silentErrors(),
        })
        .subscribe({
          next: (c) => {
            this.company.set(c);
            resolve();
          },
          error: () => resolve(),
        });
    });
  }

  /** Applies a saved profile (names and logo) at once. */
  apply(change: Pick<PublicCompany, 'nameAr' | 'nameEn' | 'logoVersion'>): void {
    const current = this.company();
    this.company.set({ code: current?.code ?? '', ...change });
  }
}

/** Starts loading the branding at start-up without holding the first render. */
export function provideBranding(): EnvironmentProviders {
  return provideAppInitializer(() => {
    void inject(CompanyBrandingService).load();
  });
}
