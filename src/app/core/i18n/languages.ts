export type LanguageCode = 'ar' | 'en';
export type TextDirection = 'rtl' | 'ltr';

export interface Language {
  code: LanguageCode;
  label: string;
  dir: TextDirection;
}

export const LANGUAGES: readonly Language[] = [
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'en', label: 'English', dir: 'ltr' },
];

export const DEFAULT_LANGUAGE: LanguageCode = 'ar';
export const FALLBACK_LANGUAGE: LanguageCode = 'en';
