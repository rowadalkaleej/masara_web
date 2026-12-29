import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  inject,
  input,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, inlineApiErrorKey } from '@shared';
import { Address, FourPartName } from '../data-access/models';

// ---------------------------------------------------------------- dates (S9)

/** The Umm al-Qura Hijri date of a Gregorian ISO date (`yyyy-MM-dd`), in the given language. */
export function hijriDate(iso: string | null | undefined, lang: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  try {
    return new Intl.DateTimeFormat(`${lang === 'ar' ? 'ar-SA' : 'en'}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return '';
  }
}

/** `{{ student.dateOfBirth | hijri }}`: the Hijri date next to a Gregorian one. Follows the language. */
@Pipe({ name: 'hijri', pure: false })
export class HijriPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(value: string | null | undefined): string {
    return hijriDate(value, this.language.code());
  }
}

/** The person's name in the active language: the English name when there is one in English. */
export function personName(lang: string, ar: string, en: string | null | undefined): string {
  return lang === 'en' && en ? en : ar;
}

/** `{{ row | studentName }}` for anything with `fullNameAr` / `fullNameEn`, or `nameAr` / `nameEn` where the English one can be missing. */
@Pipe({ name: 'studentName', pure: false })
export class StudentNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(
    value:
      | { fullNameAr: string; fullNameEn?: string | null }
      | { nameAr: string; nameEn: string | null }
      | null
      | undefined,
  ): string {
    if (!value) return '';
    // The details of a student have `nameAr` too: the parts of the name, for a form.
    const [ar, en] =
      'fullNameAr' in value ? [value.fullNameAr, value.fullNameEn] : [value.nameAr, value.nameEn];
    return personName(this.language.code(), ar, en);
  }
}

/** `{{ row | localPair: 'grade' }}`: `gradeNameAr` / `gradeNameEn` in the active language, or "—". */
@Pipe({ name: 'localPair', pure: false })
export class LocalPairPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(value: object | null | undefined, prefix: string): string {
    if (!value) return '—';
    const v = value as Record<string, string | null | undefined>;
    const ar = v[`${prefix}NameAr`];
    const en = v[`${prefix}NameEn`];
    return (this.language.code() === 'ar' ? ar : en || ar) || '—';
  }
}

// ---------------------------------------------------------------- four-part name

export type NameForm = FormGroup<{
  first: FormControl<string>;
  father: FormControl<string>;
  grandfather: FormControl<string>;
  family: FormControl<string>;
}>;

export function nameForm(required: boolean): NameForm {
  const part = () =>
    new FormControl('', {
      nonNullable: true,
      validators: required
        ? [Validators.required, Validators.maxLength(50)]
        : [Validators.maxLength(50)],
    });
  return new FormGroup({ first: part(), father: part(), grandfather: part(), family: part() });
}

export function nameValue(form: NameForm): FourPartName {
  const v = form.getRawValue();
  const c = (s: string) => s.trim() || null;
  return {
    first: c(v.first),
    father: c(v.father),
    grandfather: c(v.grandfather),
    family: c(v.family),
  };
}

export function resetName(form: NameForm, name: FourPartName | null | undefined): void {
  form.reset({
    first: name?.first ?? '',
    father: name?.father ?? '',
    grandfather: name?.grandfather ?? '',
    family: name?.family ?? '',
  });
}

/**
 * The four parts of a name as one group, with the full name shown beneath. `textDir` is the direction of the characters only.
 * It must not be called `dir`: that would also land on this element, and Material's fields inside would be drawn for the
 * direction of the page while the browser lays them out in the other one.
 */
@Component({
  selector: 'app-name-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <fieldset class="name" [formGroup]="group()">
      <legend>{{ legend() }}</legend>
      <div class="form-grid four">
        @for (part of parts; track part) {
          <app-form-field
            [label]="'students.name.' + part | transloco"
            [for]="prefix() + '-' + part"
            [required]="isRequired(part)"
            [control]="group().controls[part]"
          >
            <mat-form-field>
              <input
                matInput
                [id]="prefix() + '-' + part"
                [formControlName]="part"
                [attr.dir]="textDir()"
                autocomplete="off"
              />
            </mat-form-field>
          </app-form-field>
        }
      </div>
      <p class="muted preview">
        <bdi [attr.dir]="textDir()">{{ preview() }}</bdi>
      </p>
    </fieldset>
  `,
  styles: `
    fieldset {
      border: 0;
      padding: 0;
      margin: 0;
    }
    legend {
      font-weight: 600;
      margin-block-end: 8px;
    }
    .four {
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    }
    .preview {
      margin: 4px 0 0;
      min-block-size: 1.2em;
    }
  `,
})
export class NameFields {
  readonly group = input.required<NameForm>();
  readonly legend = input.required<string>();
  readonly prefix = input.required<string>();
  readonly textDir = input<'rtl' | 'ltr'>('rtl');
  protected readonly parts = ['first', 'father', 'grandfather', 'family'] as const;

  /** The form decides, so the star and the check agree. */
  protected isRequired(part: keyof NameForm['controls']): boolean {
    return this.group().controls[part].hasValidator(Validators.required);
  }

  protected preview(): string {
    const v = this.group().getRawValue();
    return [v.first, v.father, v.grandfather, v.family]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' ');
  }
}

// ---------------------------------------------------------------- national address (S8)

export type AddressForm = FormGroup<{
  buildingNumber: FormControl<string>;
  street: FormControl<string>;
  district: FormControl<string>;
  city: FormControl<string>;
  postalCode: FormControl<string>;
  additionalNumber: FormControl<string>;
  shortCode: FormControl<string>;
  unitNumber: FormControl<string>;
}>;

export function addressForm(): AddressForm {
  const t = (max: number, pattern?: RegExp) =>
    new FormControl('', {
      nonNullable: true,
      validators: pattern
        ? [Validators.maxLength(max), Validators.pattern(pattern)]
        : [Validators.maxLength(max)],
    });
  return new FormGroup({
    buildingNumber: t(4, /^\d{4}$/),
    street: t(100),
    district: t(100),
    city: t(100),
    postalCode: t(5, /^\d{5}$/),
    additionalNumber: t(4, /^\d{4}$/),
    shortCode: t(8, /^[A-Za-z]{4}\d{4}$/),
    unitNumber: t(10),
  });
}

export function addressValue(form: AddressForm): Address {
  const v = form.getRawValue();
  const c = (s: string) => s.trim() || null;
  return {
    buildingNumber: c(v.buildingNumber),
    street: c(v.street),
    district: c(v.district),
    city: c(v.city),
    postalCode: c(v.postalCode),
    additionalNumber: c(v.additionalNumber),
    shortCode: c(v.shortCode)?.toUpperCase() ?? null,
    unitNumber: c(v.unitNumber),
  };
}

export function resetAddress(form: AddressForm, a: Address | null | undefined): void {
  form.reset({
    buildingNumber: a?.buildingNumber ?? '',
    street: a?.street ?? '',
    district: a?.district ?? '',
    city: a?.city ?? '',
    postalCode: a?.postalCode ?? '',
    additionalNumber: a?.additionalNumber ?? '',
    shortCode: a?.shortCode ?? '',
    unitNumber: a?.unitNumber ?? '',
  });
}

export const ADDRESS_FIELDS = [
  'buildingNumber',
  'street',
  'district',
  'city',
  'postalCode',
  'additionalNumber',
  'shortCode',
  'unitNumber',
] as const;

/** The Saudi national address fields with their format checks (building and additional numbers 4 digits, postal code 5). */
@Component({
  selector: 'app-address-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <div class="form-grid" [formGroup]="group()">
      @for (f of fields; track f) {
        <app-form-field
          [label]="'students.address.' + f | transloco"
          [for]="prefix() + '-' + f"
          [hint]="hints[f] ? ('students.address.hints.' + f | transloco) : ''"
          [control]="group().controls[f]"
        >
          <mat-form-field>
            <input
              matInput
              [id]="prefix() + '-' + f"
              [formControlName]="f"
              [attr.dir]="ltr.includes(f) ? 'ltr' : null"
              autocomplete="off"
            />
          </mat-form-field>
        </app-form-field>
      }
    </div>
  `,
})
export class AddressFields {
  readonly group = input.required<AddressForm>();
  readonly prefix = input('address');
  protected readonly fields = ADDRESS_FIELDS;
  protected readonly ltr: readonly string[] = [
    'buildingNumber',
    'postalCode',
    'additionalNumber',
    'shortCode',
    'unitNumber',
  ];
  protected readonly hints: Record<string, boolean> = {
    buildingNumber: true,
    postalCode: true,
    additionalNumber: true,
    shortCode: true,
  };
}

/** One line for an address on read screens. */
export function addressLine(a: Address | null | undefined): string {
  if (!a) return '—';
  const parts = [a.buildingNumber, a.street, a.district, a.city, a.postalCode, a.additionalNumber]
    .filter((p) => !!p)
    .join('، ');
  return parts || '—';
}

/**
 * The message key of an error on a Students screen. Codes of the Identity and Notifications modules (phone and
 * one-time code checks) are translated in the Students scope, since those scopes are not loaded here.
 */
export function studentsErrorKey(error: { status: number; code: string }): string | null {
  if (error.code.startsWith('identity.') || error.code.startsWith('notifications.')) {
    return `students.errors.other.${error.code.replaceAll('.', '_')}`;
  }
  return inlineApiErrorKey(error);
}
