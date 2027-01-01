import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { DEFAULT_LANGUAGE, LANGUAGES, Language, LanguageCode } from './languages';

const STORAGE_KEY = 'masara.lang';

/** Owns the active UI language and keeps `<html lang dir>` in sync for RTL support. */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);

  readonly languages = LANGUAGES;
  private readonly current = signal<Language>(this.find(DEFAULT_LANGUAGE));

  readonly language = this.current.asReadonly();
  readonly code = computed(() => this.current().code);
  /** The language that `toggle` changes to. */
  readonly other = computed<LanguageCode>(() => (this.code() === 'ar' ? 'en' : 'ar'));
  readonly dir = computed(() => this.current().dir);

  /** Called once at startup. Resolves after the root translation file is loaded. */
  init(): Promise<unknown> {
    return this.use(this.readStored() ?? DEFAULT_LANGUAGE);
  }

  use(code: LanguageCode): Promise<unknown> {
    const language = this.find(code);
    this.current.set(language);
    this.applyToDocument(language);
    this.store(code);
    this.transloco.setActiveLang(code);
    return firstValueFrom(this.transloco.load(code));
  }

  /** Whether this browser already has a language the user picked (or the app applied) before. */
  hasStoredChoice(): boolean {
    return this.readStored() !== null;
  }

  /** The organization's default language (decision D1) for a browser with no choice yet: applied, not stored, so
   * a later change of the default still reaches it until the user picks a language themselves. */
  applyDefault(code: string): Promise<unknown> {
    const known = LANGUAGES.find((l) => l.code === code);
    if (!known || this.hasStoredChoice() || known.code === this.code()) {
      return Promise.resolve();
    }
    const language = known;
    this.current.set(language);
    this.applyToDocument(language);
    this.transloco.setActiveLang(language.code);
    return firstValueFrom(this.transloco.load(language.code));
  }

  toggle(): Promise<unknown> {
    return this.use(this.other());
  }

  private applyToDocument(language: Language): void {
    const html = this.document.documentElement;
    html.lang = language.code;
    html.dir = language.dir;
  }

  private find(code: LanguageCode): Language {
    return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
  }

  private readStored(): LanguageCode | null {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return LANGUAGES.some((l) => l.code === value) ? (value as LanguageCode) : null;
    } catch {
      return null;
    }
  }

  private store(code: LanguageCode): void {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Storage may be unavailable (private mode); language still applies for this session.
    }
  }
}
