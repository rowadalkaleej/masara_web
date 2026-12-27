import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';

/** The text of a number with the digits and the decimal sign that a program reads. Both can be Arabic, and a comma is a decimal sign too. */
export const westernNumber = (text: string): string =>
  text
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace('٫', '.')
    // In "1,000" it is none, and nobody is asked to guess.
    .replace(/,(?!\d{3}$)/, '.');

/** A typed number: null for an empty text, and `invalid` for one that is no number. */
export function readNumber(text: string): number | null | 'invalid' {
  const western = westernNumber(text);
  if (!western) return null;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(western) ? Number(western) : 'invalid';
}

/**
 * A text field for a number, which `type="number"` is not good for: it takes no Arabic digits, and hands out nothing for what it cannot
 * read, as if the field were empty. Here such a text stays, and the control is invalid. For a `FormControl<number | null>`.
 */
@Directive({
  selector: 'input[appNumberText]',
  host: {
    type: 'text',
    dir: 'ltr',
    autocomplete: 'off',
    '(input)': 'read()',
    '(blur)': 'touched()',
  },
  providers: [
    { provide: NG_VALUE_ACCESSOR, multi: true, useExisting: forwardRef(() => NumberText) },
    { provide: NG_VALIDATORS, multi: true, useExisting: forwardRef(() => NumberText) },
  ],
})
export class NumberText implements ControlValueAccessor, Validator {
  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private isInvalid = false;
  private changed: (value: number | null) => void = () => undefined;
  protected touched: () => void = () => undefined;

  writeValue(value: number | null): void {
    this.isInvalid = false;
    this.input.value = value === null ? '' : String(value);
  }

  registerOnChange(changed: (value: number | null) => void): void {
    this.changed = changed;
  }

  registerOnTouched(touched: () => void): void {
    this.touched = touched;
  }

  setDisabledState(isDisabled: boolean): void {
    this.input.disabled = isDisabled;
  }

  validate(): ValidationErrors | null {
    return this.isInvalid ? { number: true } : null;
  }

  protected read(): void {
    const value = readNumber(this.input.value);
    this.isInvalid = value === 'invalid';
    this.changed(value === 'invalid' ? null : value);
  }
}
