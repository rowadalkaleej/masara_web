import { TestBed } from '@angular/core/testing';
import { provideTheme } from '@core';
import { RatingPicker, diagnosisErrorKey } from './diagnosis-ui';
import { filledValues, sidesOf, valueOf } from './report-fields';
import { ReportFields } from './report-fields';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { FieldValue, ReportFieldDto } from '../data-access/models';

const transloco = TranslocoTestingModule.forRoot({
  langs: { en: {} },
  translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
});

describe('diagnosis ui helpers', () => {
  it('maps every diagnosis error code to its own text, engine-like or not', () => {
    expect(diagnosisErrorKey({ status: 404, code: 'diagnosis.records.not_found' })).toBe(
      'diagnosis.errors.records_not_found',
    );
    expect(diagnosisErrorKey({ status: 409, code: 'diagnosis.care_team.duplicate' })).toBe(
      'diagnosis.errors.care_team_duplicate',
    );
    expect(diagnosisErrorKey({ status: 403, code: 'diagnosis.records.suggest_only' })).toBe(
      'diagnosis.errors.records_suggest_only',
    );
    // Other modules' codes keep the shared rule (server errors are shown by the global handler).
    expect(diagnosisErrorKey({ status: 500, code: 'common.unexpected' })).toBeNull();
  });

  it('enters a per-ear or per-eye field for the right and the left side', () => {
    expect(sidesOf({ perSide: 'Ear' })).toEqual(['Right', 'Left']);
    expect(sidesOf({ perSide: null })).toEqual([null]);
  });

  it('keeps one value per field and side, and drops empty ones before saving', () => {
    const values: FieldValue[] = [];
    valueOf(values, 'f1', 'Right').number = 40;
    valueOf(values, 'f1', 'Left');
    valueOf(values, 'f2', null).text = '  ';
    expect(valueOf(values, 'f1', 'Right').number).toBe(40);
    expect(values.length).toBe(3);
    expect(filledValues(values)).toEqual([{ fieldId: 'f1', side: 'Right', number: 40 }]);
  });
});

describe('RatingPicker', () => {
  const rating = Array.from({ length: 11 }, (_, v) => ({
    value: v,
    meaningAr: `معنى ${v}`,
    meaningEn: `Meaning ${v}`,
  }));

  it('shows one radio per number 0–10, the meaning of the choice and marks a weak point', () => {
    TestBed.configureTestingModule({
      imports: [RatingPicker, transloco],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(RatingPicker);
    fixture.componentRef.setInput('name', 'x');
    fixture.componentRef.setInput('rating', rating);
    fixture.componentRef.setInput('weakBelow', 7);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const radios = el.querySelectorAll('input[type=radio]') as NodeListOf<HTMLInputElement>;
    expect(radios.length).toBe(11);
    expect(radios[4].getAttribute('aria-label')).toContain('معنى 4');
    radios[4].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe(4);
    expect(el.querySelector('.meaning')?.textContent).toContain('معنى 4');
    expect(el.querySelector('.chip.weak')).not.toBeNull();
    radios[9].click();
    fixture.detectChanges();
    expect(el.querySelector('.chip.weak')).toBeNull();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(radios[0].disabled).toBe(true);
  });
});

describe('ReportFields', () => {
  const field = (over: Partial<ReportFieldDto>): ReportFieldDto => ({
    id: over.code,
    code: 'f',
    nameAr: 'حقل',
    nameEn: 'Field',
    kind: 'Number',
    required: false,
    isActive: true,
    options: [],
    ...over,
  });

  it('renders an input per kind and a right and a left column for per-side fields', async () => {
    TestBed.configureTestingModule({
      imports: [ReportFields, transloco],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(ReportFields);
    fixture.componentRef.setInput('fields', [
      field({ code: 'iq', kind: 'Number', unit: 'pts', min: 40, max: 160 }),
      field({ code: 'pta', kind: 'Number', perSide: 'Ear' }),
      field({ code: 'note', kind: 'Text' }),
      field({ code: 'seen', kind: 'Date' }),
      field({
        code: 'aids',
        kind: 'MultiChoice',
        options: [
          { id: 'o1', code: 'o1', nameAr: 'أ', nameEn: 'A', isActive: true },
          { id: 'o2', code: 'o2', nameAr: 'ب', nameEn: 'B', isActive: true },
        ],
      }),
      field({ code: 'old', kind: 'Text', isActive: false }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('fieldset').length).toBe(5);
    expect(el.querySelector('#rf-iq-x')).not.toBeNull();
    expect(el.querySelector('#rf-pta-Right')).not.toBeNull();
    expect(el.querySelector('#rf-pta-Left')).not.toBeNull();
    expect(el.querySelector('#rf-seen-x')?.getAttribute('type')).toBe('date');
    expect(el.querySelectorAll('mat-checkbox').length).toBe(2);
    expect(el.textContent).toContain('pts');
  });
});
