import { ValidationErrors } from '@angular/forms';

export interface ErrorKey {
  key: string;
  params: Record<string, unknown>;
}

/**
 * The translation key for a control's first error. Client validators map to `validation.*` keys (the
 * same codes the API uses); a server error set by `applyApiErrors` carries its own code.
 */
export function controlErrorKey(errors: ValidationErrors | null): ErrorKey | null {
  if (!errors) {
    return null;
  }
  // A date that cannot be read has no value either, but the field is not empty.
  const [name, value] = Object.entries(errors['date'] ? { date: errors['date'] } : errors)[0];
  switch (name) {
    case 'api':
      return { key: value.code, params: value.args ?? {} };
    case 'required':
      return { key: 'validation.required', params: {} };
    case 'bothLanguages':
      return { key: 'validation.both_languages', params: {} };
    case 'email':
      return { key: 'validation.email', params: {} };
    case 'number':
      return { key: 'validation.number', params: {} };
    case 'integer':
      return { key: 'validation.integer', params: {} };
    case 'min':
    case 'max':
      return { key: 'validation.out_of_range', params: {} };
    case 'date':
      return { key: 'validation.date', params: value };
    case 'dateMin':
      return { key: 'validation.date_min', params: value };
    case 'dateMax':
      return { key: 'validation.date_max', params: value };
    case 'maxlength':
      return { key: 'validation.max_length', params: { max: value.requiredLength } };
    case 'minlength':
      return { key: 'validation.min_length', params: { min: value.requiredLength } };
    default:
      return { key: 'validation.invalid', params: {} };
  }
}
