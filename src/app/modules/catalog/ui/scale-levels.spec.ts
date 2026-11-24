import { ScaleLevel, scaleLevelsError } from './scale-levels';

const level = (value: number, code: string, meetsMastery = false): ScaleLevel =>
  ({ value, code, nameAr: 'م', nameEn: 'L', meetsMastery }) as ScaleLevel;

describe('scaleLevelsError', () => {
  it('accepts increasing values with one mastery level', () => {
    expect(scaleLevelsError([level(1, 'EMERGING'), level(2, 'MASTERED', true)])).toBeNull();
  });

  it('needs between 2 and 10 levels', () => {
    expect(scaleLevelsError([level(1, 'ONE', true)])).toBe(
      'catalog.errors.evaluation_scales.levels_invalid',
    );
  });

  it('refuses the reserved "not assessed" codes', () => {
    expect(scaleLevelsError([level(0, 'na'), level(1, 'YES', true)])).toBe(
      'catalog.errors.evaluation_scales.reserved_level',
    );
  });

  it('refuses duplicate codes, values out of order and no mastery level', () => {
    expect(scaleLevelsError([level(1, 'A'), level(2, 'A', true)])).toBe(
      'catalog.errors.evaluation_scales.levels_invalid',
    );
    expect(scaleLevelsError([level(2, 'A'), level(1, 'B', true)])).toBe(
      'catalog.errors.evaluation_scales.levels_order',
    );
    expect(scaleLevelsError([level(1, 'A'), level(2, 'B')])).toBe(
      'catalog.errors.evaluation_scales.mastery_required',
    );
  });
});
