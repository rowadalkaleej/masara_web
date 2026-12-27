import { TestBed } from '@angular/core/testing';
import { EffectiveSettingsService, LanguageService } from '@core';
import { monthInWords } from './day-text';

describe('monthInWords', () => {
  const of = (calendar: string, language: string) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: LanguageService, useValue: { code: () => language } },
        { provide: EffectiveSettingsService, useValue: { calendar: () => calendar } },
      ],
    });
    return TestBed.runInInjectionContext(monthInWords)('2026-02');
  };

  it('is one month in the Gregorian calendar', () => {
    expect(of('gregorian', 'en')).toBe('February 2026');
  });

  it('names both months that it falls in when the school goes by the Hijri calendar', () => {
    expect(of('hijri', 'en')).toMatch(/^Sha.ban.*Ramadan 1447 AH$/);
    expect(of('hijri', 'ar')).toMatch(/شعبان.*رمضان/);
  });
});
