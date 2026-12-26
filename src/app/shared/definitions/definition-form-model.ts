import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ApiError } from '@core';
import { DefinitionField, apiErrorKey, inlineApiErrorKey } from './definition-config';

/** Codes: 2–30 of A–Z, 0–9, "_" and "-", upper-cased as typed, fixed after creation. */
const CODE_PATTERN = /^[A-Z0-9_-]{2,30}$/;

export function codeControl(): FormControl<string> {
  return new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(CODE_PATTERN)],
  });
}

export function nameControl(): FormControl<string> {
  return new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(200)],
  });
}

export function descriptionControl(): FormControl<string> {
  return new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) });
}

/** For the input event of a code's field. */
export function upperCaseCode(code: FormControl<string>): void {
  const upper = code.value.toUpperCase();
  if (upper !== code.value) code.setValue(upper);
}

/** A hidden field is not sent, so it must not hold back the save either: a disabled control is not validated. */
export function disableHidden(
  fields: readonly DefinitionField[],
  controlOf: (field: DefinitionField) => AbstractControl,
  visible: (field: DefinitionField) => boolean,
): void {
  for (const field of fields) {
    const control = controlOf(field);
    if (visible(field) === control.enabled) continue;
    if (control.enabled) control.disable({ emitEvent: false });
    else control.enable({ emitEvent: false });
  }
}

/**
 * Clears the API's errors before the next save. A change to another field may have fixed them (the two ends of
 * a range), and only the API can tell.
 */
export function clearApiErrors(control: AbstractControl): void {
  if (control instanceof FormGroup || control instanceof FormArray) {
    Object.values<AbstractControl>(control.controls).forEach(clearApiErrors);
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
        value: new FormControl<number | null>(null, [...required, ...numberValidators(field)]),
        unit: new FormControl<string | null>(field.options?.[0] ?? null),
      });
    case 'number':
      return new FormControl<number | null>(null, [...required, ...numberValidators(field)]);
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

/** For a number field that may stay empty. */
export const wholeNumber: ValidatorFn = ({ value }) =>
  value === null || value === '' || Number.isInteger(Number(value)) ? null : { integer: true };

function numberValidators({ integer, min, max }: DefinitionField): ValidatorFn[] {
  return [
    ...(integer ? [wholeNumber] : []),
    ...(min !== undefined ? [Validators.min(min)] : []),
    ...(max !== undefined ? [Validators.max(max)] : []),
  ];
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
 * `attributes.levels`), translating the codes; returns the translation keys of the errors no control can show: none
 * matches, or it is disabled and so never at fault.
 */
export function applyDefinitionErrors(form: FormGroup, error: ApiError): string[] {
  const unmatched = new Set<string>();
  for (const fieldError of error.errors ?? []) {
    const key = apiErrorKey(fieldError.code);
    const control = closestControl(form, fieldError.field);
    if (control?.enabled) {
      control.setErrors({ ...(control.errors ?? {}), api: { ...fieldError, code: key } });
      control.markAsTouched();
    } else {
      unmatched.add(key);
    }
  }
  return [...unmatched];
}

/**
 * Shows why the API refused a save: its field errors on their fields, and a refusal that names no field on the one it
 * is about. Returns the translation keys to show beside the form. What the user was told already is not said again,
 * and a stale version is left to the page.
 */
export function refuseDefinition(form: FormGroup, error: ApiError): string[] {
  if (error.code === 'validation.failed') return applyDefinitionErrors(form, error);
  if (!inlineApiErrorKey(error)) return [];
  const errors = [{ field: fieldOfCode(error.code), code: error.code }];
  return applyDefinitionErrors(form, { ...error, errors });
}

function fieldOfCode(code: string): string {
  if (code.endsWith('.code_taken') || code.endsWith('.code_invalid')) return 'code';
  if (code.endsWith('.name_taken')) return 'nameAr';
  return code.includes('parent') ? 'parentId' : '';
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
