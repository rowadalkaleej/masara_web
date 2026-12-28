import { Pipe, PipeTransform, inject } from '@angular/core';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { MatDialogConfig } from '@angular/material/dialog';
import { ApiError, EffectiveSettingsService, LanguageService } from '@core';
import { formatAppDate } from '@shared';
import { RELATIONS } from '../data-access/models';
import { personName, studentsErrorKey } from './student-ui';

/** A click outside must not lose what was typed. */
export const ERASURE_DIALOG: MatDialogConfig = {
  width: '40rem',
  maxWidth: 'calc(100vw - 32px)',
  disableClose: true,
};

/** The longest note, proof or reason that the API takes. */
export const TEXT_MAX = 1000;
export const EXTENSION_REASON_MAX = 300;
export const EXTENSION_DAYS_MAX = 30;

/** From this age a guardian needs a proof that the guardianship continues. */
const ADULT = 18;

/** A name inside a sentence keeps its own direction. */
export const isolate = (text: string) => `\u2068${text}\u2069`;

/** A day without a time, always left to right. `appDate` would move it to the time zone of the branch. */
export function dayText(): (day: string) => string {
  const settings = inject(EffectiveSettingsService);
  return (day) =>
    `\u2066${formatAppDate(day, 'date', {
      timeZone: 'UTC',
      dateFormat: settings.dateFormat(),
      calendar: settings.calendar(),
    })}\u2069`;
}

/** `{{ '2027-01-10' | day }}`; "—" for none. */
@Pipe({ name: 'day', pure: false })
export class DayPipe implements PipeTransform {
  private readonly text = dayText();
  transform(day: string | null | undefined): string {
    return day ? this.text(day) : '—';
  }
}

/** `{{ row | personName }}` for a student of the list of ended periods, who can be without an English name. */
@Pipe({ name: 'personName', pure: false })
export class PersonNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform({ nameAr, nameEn }: { nameAr: string; nameEn: string | null }): string {
    return personName(this.language.code(), nameAr, nameEn);
  }
}

/** The key of a relation of the list, or null for one in own words. */
export const relationKey = (relation: string): string | null =>
  (RELATIONS as string[]).includes(relation) ? `students.relations.${relation}` : null;

/** Whether somebody born on `born` is an adult on `today`, both `yyyy-MM-dd`. */
export function isAdult(born: string, today: string): boolean {
  const birthday = `${Number(born.slice(0, 4)) + ADULT}${born.slice(4, 10)}`;
  return birthday <= today;
}

const plain = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** One of these names was typed. */
export const oneOf = (...names: (string | null)[]): ValidatorFn => {
  const known = names.filter((n) => !!n).map((n) => plain(n!));
  return ({ value }: AbstractControl<string>): ValidationErrors | null =>
    !value.trim() ? { required: true } : known.includes(plain(value)) ? null : { other: true };
};

/** Like `Validators.required`, also for a text of spaces only, as the API checks it. */
export const notBlank = ({ value }: AbstractControl<string>): ValidationErrors | null =>
  value.trim() ? null : { required: true };

export const textOrNull = (text: string): string | null => text.trim() || null;

/** No answer came, or none that says what happened: an erasure can be done all the same. */
export const isUnanswered = (e: ApiError): boolean => e.status === 0 || e.status >= 500;

/** Why an erasure was refused, said beside it: its requests raise no message of their own. */
export const erasureErrorKey = (e: ApiError, noAnswer: string): string =>
  isUnanswered(e)
    ? noAnswer
    : (studentsErrorKey(e) ??
      (e.status === 403 ? 'errors.forbidden' : 'errors.concurrencyConflict'));
