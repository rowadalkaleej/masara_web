import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ApiError } from '@core';
import { applyApiErrors } from './apply-api-errors';
import { controlErrorKey } from './control-error-key';

describe('applyApiErrors', () => {
  const error: ApiError = {
    status: 400,
    code: 'validation.failed',
    title: 'Bad Request',
    errors: [
      { field: 'nameAr', code: 'validation.required', detail: 'Arabic name is required.' },
      { field: 'address.city', code: 'validation.max_length', detail: 'Too long.' },
      { field: 'unknownField', code: 'validation.invalid', detail: 'x' },
    ],
  };

  it('puts each field error on its control, nested paths included, and returns the unmatched ones', () => {
    const form = new FormGroup({
      nameAr: new FormControl(''),
      address: new FormGroup({ city: new FormControl('') }),
    });

    const unmatched = applyApiErrors(form, error);

    expect(form.get('nameAr')?.errors?.['api'].code).toBe('validation.required');
    expect(form.get('nameAr')?.touched).toBe(true);
    expect(form.get('address.city')?.errors?.['api'].code).toBe('validation.max_length');
    expect(unmatched.map((e) => e.field)).toEqual(['unknownField']);
  });
});

describe('controlErrorKey', () => {
  it('maps client validators to the same validation codes the API uses', () => {
    const control = new FormControl('', [Validators.required]);
    expect(controlErrorKey(control.errors)).toEqual({ key: 'validation.required', params: {} });

    control.setValidators([Validators.maxLength(3)]);
    control.setValue('abcd');
    expect(controlErrorKey(control.errors)).toEqual({
      key: 'validation.max_length',
      params: { max: 3 },
    });
  });

  it('uses the server code for API errors', () => {
    expect(
      controlErrorKey({ api: { field: 'code', code: 'organization.branch.code_taken' } })?.key,
    ).toBe('organization.branch.code_taken');
  });

  it('returns null for a valid control', () => {
    expect(controlErrorKey(null)).toBeNull();
  });
});
