import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ApiError } from '@core';
import { DefinitionField } from './definition-config';
import {
  applyDefinitionErrors,
  clearApiErrors,
  codeControl,
  disableHidden,
  fieldControl,
  refuseDefinition,
  toApiValue,
  toFormValue,
  upperCaseCode,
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

  it('refuses a fraction where the field takes whole numbers only', () => {
    const whole = fieldControl(field('number', { integer: true, min: 0 }));
    whole.setValue(12.5);
    expect(whole.errors).toEqual({ integer: true });
    whole.setValue(12);
    expect(whole.valid).toBe(true);
    whole.setValue(null);
    expect(whole.valid).toBe(true);
    const any = fieldControl(field('number'));
    any.setValue(12.5);
    expect(any.valid).toBe(true);
    const length = fieldControl(field('duration', { integer: true, options: ['Weeks'] }));
    length.get('value')!.setValue(1.5);
    expect(length.get('value')!.errors).toEqual({ integer: true });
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

  it('says beside the form what is wrong with a field that is disabled, and so never at fault', () => {
    const form = new FormGroup({ code: new FormControl({ value: 'A', disabled: true }) });
    const error = {
      status: 400,
      code: 'validation.failed',
      errors: [{ field: 'code', code: 'validation.invalid' }],
    } as unknown as ApiError;
    expect(applyDefinitionErrors(form, error)).toEqual(['validation.invalid']);
  });

  it('puts a refusal that names no field on the field it is about', () => {
    const refused = (code: string, status = 409) => {
      const form = new FormGroup({
        code: new FormControl(''),
        nameAr: new FormControl(''),
        parentId: new FormControl(''),
      });
      const rest = refuseDefinition(form, { code, status } as ApiError);
      const at = Object.entries(form.controls).filter(([, c]) => c.errors?.['api']);
      return { at: at.map(([key]) => key), rest };
    };
    expect(refused('catalog.goals.code_taken')).toEqual({ at: ['code'], rest: [] });
    expect(refused('catalog.goals.name_taken')).toEqual({ at: ['nameAr'], rest: [] });
    expect(refused('catalog.goals.parent_inactive')).toEqual({ at: ['parentId'], rest: [] });
    expect(refused('catalog.goals.other')).toEqual({
      at: [],
      rest: ['catalog.errors.goals.other'],
    });
    // The user was told already.
    expect(refused('common.unavailable', 503)).toEqual({ at: [], rest: [] });
    expect(refused('common.concurrency_conflict', 412)).toEqual({ at: [], rest: [] });
  });

  it('takes a code in capitals, and leaves hidden fields out of the check', () => {
    const code = codeControl();
    code.setValue('early_1');
    expect(code.valid).toBe(false);
    upperCaseCode(code);
    expect(code.value).toBe('EARLY_1');
    expect(code.valid).toBe(true);

    const x = fieldControl(field('text', { required: true }));
    disableHidden(
      [field('text')],
      () => x,
      () => false,
    );
    expect(x.disabled).toBe(true);
    disableHidden(
      [field('text')],
      () => x,
      () => true,
    );
    expect(x.enabled).toBe(true);
  });
});
