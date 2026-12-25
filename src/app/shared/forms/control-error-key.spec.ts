import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { controlErrorKey } from './control-error-key';

describe('controlErrorKey', () => {
  it('says what is wrong with a number', () => {
    expect(controlErrorKey({ integer: true })!.key).toBe('validation.integer');
    expect(controlErrorKey({ min: { min: 1, actual: 0 } })!.key).toBe('validation.out_of_range');
    expect(controlErrorKey({ max: { max: 9, actual: 10 } })!.key).toBe('validation.out_of_range');
    expect(ar.validation.integer).toBeTruthy();
    expect(en.validation.integer).toBeTruthy();
  });
});
