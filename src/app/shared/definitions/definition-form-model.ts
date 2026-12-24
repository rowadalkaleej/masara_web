import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ApiError } from '@core';
import { DefinitionField, apiErrorKey } from './definition-config';

/**
 * Clears the API's errors before the next save. A change to another field may have fixed them (the two ends of
 * a range), and only the API can tell.
 */
export function clearApiErrors(control: AbstractControl): void {
  if (control instanceof FormGroup) {
    Object.values(control.controls).forEach(clearApiErrors);
  }
  if (control.errors?.['api']) {
    control.updateValueAndValidity();
  }
}

/** The form control of one attribute or link set, empty. */
export function fieldControl(field: DefinitionField): AbstractControl {
  const required = field.required ? [Validators.required] : [];
  switch (field.kind) {
    case 'localizedText':
      return new FormGroup(
        {
          ar: new FormControl('', { nonNullable: true, validators: maxLength(field) }),
          en: new FormControl('', { nonNullable: true, validators: maxLength(field) }),
        },
        localizedErrors(field),
      );
    case 'duration':
      return new FormGroup({
        value: new FormControl<number | null>(null, [
          ...required,
          ...(field.min !== undefined ? [Validators.min(field.min)] : []),
          ...(field.max !== undefined ? [Validators.max(field.max)] : []),
        ]),
        unit: new FormControl<string | null>(field.options?.[0] ?? null),
      });
    case 'number':
      return new FormControl<number | null>(null, [
        ...required,
        ...(field.min !== undefined ? [Validators.min(field.min)] : []),
        ...(field.max !== undefined ? [Validators.max(field.max)] : []),
      ]);
    case 'enumSet':
      return new FormControl<string[]>([], { nonNullable: true });
    case 'links':
      return new FormControl<string[]>([], { nonNullable: true, validators: required });
    case 'boolean':
      return new FormControl(false, { nonNullable: true });
    case 'text':
      return new FormControl('', {
        nonNullable: true,
        validators: [...required, ...maxLength(field)],
      });
    default:
      return new FormControl<unknown>(field.initial ?? null, required);
  }
}

function maxLength(field: DefinitionField) {
  return field.maxLength ? [Validators.maxLength(field.maxLength)] : [];
}

/** The error of a text in two languages, on the pair, where its form field reads it. */
function localizedErrors(field: DefinitionField): ValidatorFn {
  return (pair) => {
    const ar = pair.get('ar')!;
    const en = pair.get('en')!;
    const missing = [ar, en].filter((text) => !text.value?.trim()).length;
    if (field.required && missing === 2) return { required: true };
    if (field.bothLanguages && missing === 1) return { bothLanguages: true };
    return ar.errors ?? en.errors;
  };
}

/** The form value of one attribute as the API returns it. */
export function toFormValue(field: DefinitionField, value: unknown): unknown {
  switch (field.kind) {
    case 'localizedText': {
      const v = (value ?? {}) as { ar?: string; en?: string };
      return { ar: v.ar ?? '', en: v.en ?? '' };
    }
    case 'duration': {
      const v = (value ?? {}) as { value?: number; unit?: string };
      return { value: v.value ?? null, unit: v.unit ?? field.options?.[0] ?? null };
    }
    case 'enumSet':
    case 'links':
      return Array.isArray(value) ? value : [];
    case 'boolean':
      return value === true;
    case 'text':
      return (value as string | undefined) ?? '';
    default:
      return value ?? null;
  }
}

/** The API value of one attribute, or undefined to leave it out. */
export function toApiValue(field: DefinitionField, value: unknown): unknown {
  switch (field.kind) {
    case 'localizedText': {
      const v = value as { ar: string; en: string };
      const out: Record<string, string> = {};
      if (v.ar.trim()) out['ar'] = v.ar.trim();
      if (v.en.trim()) out['en'] = v.en.trim();
      return Object.keys(out).length ? out : undefined;
    }
    case 'duration': {
      const v = value as { value: number | null; unit: string | null };
      return v.value === null || v.value === undefined || (v.value as unknown) === ''
        ? undefined
        : { value: Number(v.value), unit: v.unit };
    }
    case 'text':
      return (value as string).trim() || undefined;
    case 'number':
      return value === null || value === '' || value === undefined ? undefined : Number(value);
    case 'enumSet':
      return (value as string[]).length ? value : undefined;
    case 'boolean':
      return value === true;
    default:
      return value === null || value === undefined || value === '' ? undefined : value;
  }
}

/**
 * Puts the API's field errors on the closest matching control (`attributes.levels[2]` lands on
 * `attributes.levels`), translating the codes; returns the translation keys of errors no control matched.
 */
export function applyDefinitionErrors(form: FormGroup, error: ApiError): string[] {
  const unmatched: string[] = [];
  for (const fieldError of error.errors ?? []) {
    const key = apiErrorKey(fieldError.code);
    const control = closestControl(form, fieldError.field);
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), api: { ...fieldError, code: key } });
      control.markAsTouched();
    } else {
      unmatched.push(key);
    }
  }
  return unmatched;
}

function closestControl(form: FormGroup, path: string): AbstractControl | null {
  const parts = path.replace(/\[\d+\]/g, '').split('.');
  while (parts.length) {
    const control = form.get(parts.join('.'));
    if (control && !(control instanceof FormArray)) {
      return control;
    }
    parts.pop();
  }
  return null;
}
