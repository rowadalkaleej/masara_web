import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ApiError } from '@core';
import { DefinitionField } from './definition-config';
import {
  applyDefinitionErrors,
  clearApiErrors,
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

  it('needs a required text in one language, and reports a text that is too long', () => {
    const control = fieldControl(field('localizedText', { required: true, maxLength: 5 }));
    control.setValue({ ar: ' ', en: '' });
    expect(control.errors).toEqual({ required: true });
    control.setValue({ ar: '', en: 'words' });
    expect(control.valid).toBe(true);
    control.setValue({ ar: '', en: 'many words' });
    expect(control.hasError('maxlength')).toBe(true);
    expect(fieldControl(field('localizedText')).valid).toBe(true);
  });

  it('needs a text in both languages where the field asks for both', () => {
    const control = fieldControl(field('localizedText', { required: true, bothLanguages: true }));
    expect(control.errors).toEqual({ required: true });
    control.setValue({ ar: 'نص', en: ' ' });
    expect(control.errors).toEqual({ bothLanguages: true });
    control.setValue({ ar: 'نص', en: 'text' });
    expect(control.valid).toBe(true);
  });

  it('needs a link where the field is required, and starts a field at its first value', () => {
    const links = fieldControl(field('links', { required: true }));
    expect(links.hasError('required')).toBe(true);
    links.setValue(['a']);
    expect(links.valid).toBe(true);
    expect(fieldControl(field('links')).valid).toBe(true);
    expect(fieldControl(field('enum', { initial: 'A' })).value).toBe('A');
  });

  it("clears the API's errors and keeps the form's own", () => {
    const form = new FormGroup({
      to: new FormControl(3),
      attributes: new FormGroup({ name: new FormControl('', Validators.required) }),
    });
    form.controls.to.setErrors({ api: { field: 'to', code: 'validation.out_of_range' } });
    clearApiErrors(form);
    expect(form.controls.to.valid).toBe(true);
    expect(form.get('attributes.name')!.hasError('required')).toBe(true);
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
