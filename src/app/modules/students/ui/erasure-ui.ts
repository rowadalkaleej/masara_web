import { Pipe, PipeTransform, inject } from '@angular/core';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { ApiError, EffectiveSettingsService } from '@core';
import { formatAppDate } from '@shared';
import { ErasureHoldItem, ErasurePart, ErasureRequestItem } from '../data-access/erasure.models';
import { RELATIONS } from '../data-access/models';
import { NamedStudent } from './erasure-student';
import { studentsErrorKey } from './student-ui';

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

/** The student of a request or a hold. The names are null only after an erasure. */
export const studentOf = (item: ErasureRequestItem | ErasureHoldItem): NamedStudent => ({
  fullNameAr: item.studentNameAr ?? '',
  fullNameEn: item.studentNameEn,
  studentNumber: item.studentNumber,
});

/** The name of the last part of a text key: `All` for both parts, as whole sentences say it. */
export const partsKey = (parts: readonly ErasurePart[]): ErasurePart | 'All' =>
  parts.length > 1 ? 'All' : parts[0];

/** The key of a relation of the list, or null for one in own words. */
export const relationKey = (relation: string): string | null =>
  (RELATIONS as string[]).includes(relation) ? `students.relations.${relation}` : null;

/** Whether somebody born on `born` is an adult on `today`, both `yyyy-MM-dd`. */
export function isAdult(born: string, today: string): boolean {
  const year = Number(born.slice(0, 4)) + ADULT;
  const day = born.slice(5, 10);
  const isLeap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  // As the API counts it: in a year without 29 February the birthday is on the 28th.
  return `${year}-${day === '02-29' && !isLeap ? '02-28' : day}` <= today;
}

/** Without the marks that keep the direction of a name on the page, which are copied along. */
const plain = (name: string) =>
  name
    .replace(/[\u200e\u200f\u2066-\u2069]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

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
export const refusalKey = (e: ApiError): string =>
  studentsErrorKey(e) ?? (e.status === 403 ? 'errors.forbidden' : 'errors.concurrencyConflict');
