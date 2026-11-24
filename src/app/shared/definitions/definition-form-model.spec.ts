import { FormControl, FormGroup } from '@angular/forms';
import { ApiError } from '@core';
import { DefinitionField } from './definition-config';
import {
  applyDefinitionErrors,
  fieldControl,
  toApiValue,
  toFormValue,
} from './definition-form-model';

const field = (
  kind: DefinitionField['kind'],
  extra: Partial<DefinitionField> = {},
): DefinitionField => ({
  key: 'x',
  kind,
  labelKey: 'x',
  ...extra,
});

describe('definition form model', () => {
  it('drops empty values and trims text', () => {
    expect(toApiValue(field('text'), '  ')).toBeUndefined();
    expect(toApiValue(field('text'), ' a ')).toBe('a');
    expect(toApiValue(field('localizedText'), { ar: ' ', en: '' })).toBeUndefined();
    expect(toApiValue(field('localizedText'), { ar: 'نص', en: ' ' })).toEqual({ ar: 'نص' });
    expect(toApiValue(field('number'), '')).toBeUndefined();
    expect(toApiValue(field('number'), '4')).toBe(4);
    expect(toApiValue(field('enumSet'), [])).toBeUndefined();
  });

  it('round-trips a duration', () => {
    const f = field('duration', { options: ['Weeks', 'Months'] });
    expect(toFormValue(f, undefined)).toEqual({ value: null, unit: 'Weeks' });
    expect(toApiValue(f, { value: '6', unit: 'Months' })).toEqual({ value: 6, unit: 'Months' });
    expect(toApiValue(f, { value: null, unit: 'Months' })).toBeUndefined();
  });

  it('validates a required number with its range', () => {
    const control = fieldControl(field('number', { required: true, min: 5, max: 10 }));
    control.setValue(null);
    expect(control.hasError('required')).toBe(true);
    control.setValue(11);
    expect(control.hasError('max')).toBe(true);
    control.setValue(7);
    expect(control.valid).toBe(true);
  });

  it('puts API errors on the closest control and returns the rest', () => {
    const form = new FormGroup({
      code: new FormControl(''),
      attributes: new FormGroup({ levels: new FormControl([]) }),
    });
    const error = {
      status: 400,
      code: 'validation.failed',
      errors: [
        { field: 'code', code: 'catalog.skills.code_taken' },
        { field: 'attributes.levels[2].value', code: 'catalog.evaluation_scales.levels_order' },
        { field: 'somethingElse', code: 'validation.invalid' },
      ],
    } as unknown as ApiError;

    const unmatched = applyDefinitionErrors(form, error);

    expect(form.get('code')!.errors?.['api'].code).toBe('definitions.errors.code_taken');
    expect(form.get('attributes.levels')!.errors?.['api'].code).toBe(
      'catalog.errors.evaluation_scales.levels_order',
    );
    expect(unmatched).toEqual(['validation.invalid']);
  });
});
