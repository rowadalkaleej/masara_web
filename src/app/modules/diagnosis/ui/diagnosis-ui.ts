import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone, formatAppDate, inlineApiErrorKey } from '@shared';
import {
  SCAN_FILE_MAX_BYTES,
  MEDICAL_FILE_MAX_BYTES,
  MedicalFileKind,
  PersonRef,
  REFERRAL_STATES,
  ReferralQuery,
  ReferralState,
  StudentRef,
} from '../data-access/models';

type Named =
  Pick<StudentRef, 'fullNameAr' | 'fullNameEn'> | Pick<PersonRef, 'fullName' | 'fullNameEn'>;

/** A student's or staff member's name: the English one in English when there is one. */
export function displayName(lang: string, who: Named | null | undefined): string {
  if (!who) return '—';
  const main = 'fullNameAr' in who ? who.fullNameAr : who.fullName;
  return lang === 'en' && who.fullNameEn ? who.fullNameEn : main;
}

/** `{{ referral.sentBy | dxName }}`. Follows the language. */
@Pipe({ name: 'dxName', pure: false })
export class DxNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(value: Named | null | undefined): string {
    return displayName(this.language.code(), value);
  }
}

/**
 * `{{ section.student | dxStudentLine }}`: a student's name and number, for a title bar, which takes text only. The marks
 * around the number do what `<bdi dir="ltr">` does.
 */
@Pipe({ name: 'dxStudentLine', pure: false })
export class DxStudentLinePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(student: StudentRef | undefined): string {
    return student
      ? `${displayName(this.language.code(), student)} · \u2066${student.studentNumber}\u2069`
      : '';
  }
}

const TONES: Record<ReferralState, TagTone> = {
  Submitted: 'warning',
  Accepted: 'success',
  Declined: 'danger',
};

/** The state of a referral as a coloured tag. */
@Component({
  selector: 'app-referral-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{
    'diagnosis.referrals.states.' + state() | transloco
  }}</app-tag>`,
})
export class ReferralStateTag {
  readonly state = input.required<ReferralState>();
  protected readonly tone = computed(() => TONES[this.state()] ?? 'neutral');
}

const STUDENT_TONES: Record<string, TagTone> = {
  Applicant: 'warning',
  Active: 'success',
  Graduated: 'primary',
};

/** A student's status as a coloured tag, in the colours of the student screens. */
@Component({
  selector: 'app-dx-student-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{
    'diagnosis.student.statuses.' + status() | transloco
  }}</app-tag>`,
})
export class DxStudentStatusTag {
  readonly status = input.required<string>();
  protected readonly tone = computed(() => STUDENT_TONES[this.status()] ?? 'neutral');
}

/** Refusals that mean the page is out of date: someone else acted first, or the student changed. */
const OUTDATED = new Set([
  'diagnosis.referrals.already_decided',
  'diagnosis.referrals.student_left',
  'diagnosis.educational_diagnoses.already_open',
  'diagnosis.educational_diagnoses.guardian_already_told',
  'diagnosis.educational_diagnoses.not_open',
  'diagnosis.sections.not_found',
  'diagnosis.sections.signed',
  'diagnosis.sections.not_signed',
  'diagnosis.sections.not_yours',
  'diagnosis.sections.supervisor_only',
  'diagnosis.sections.items_permission',
  'diagnosis.sections.item_not_on_section',
  'diagnosis.sections.item_already_on_section',
  'diagnosis.sections.checklist_already_added',
  'diagnosis.medical_diagnoses.already_no_longer_applies',
  'diagnosis.medical_diagnoses.report_on_file',
  'diagnosis.report_uploads.already_accepted',
  'common.concurrency_conflict',
  'common.duplicate',
]);

/** Whether the page has to load its record again after this error. */
export function isOutdated(error: { code: string }): boolean {
  return OUTDATED.has(error.code);
}

/**
 * Whether the page has to load again after a refusal. For actions that check what the user typed before they send it: any
 * refusal of the module then means that something changed meanwhile, or is no longer theirs to change.
 */
export function mustReload(error: { code: string }): boolean {
  return error.code.startsWith('diagnosis.') || isOutdated(error);
}

/** What a dialog closes with: the API's answer, or the error when the page behind is out of date. */
export type DialogResult<T> = { done: T } | { error: ApiError };

/** Refusals that mean the user can no longer change this student's diagnosis, or see it at all. */
const OUT_OF_REACH = new Set([
  'diagnosis.students.not_found',
  'diagnosis.medical_diagnoses.not_found',
  'diagnosis.medical_diagnoses.supervisor_only',
  'diagnosis.report_uploads.not_found',
]);

/** Whether trying again is of no use: the page has to load again, with the buttons the user still has. */
export function isOutOfReach(error: { code: string }): boolean {
  return OUT_OF_REACH.has(error.code);
}

/**
 * The message key of an API error on a Diagnosis screen, or null when the error interceptor has already said all
 * there is to say. The module's own codes always have their own message.
 */
export function diagnosisErrorKey(error: { status: number; code: string }): string | null {
  if (error.code === 'common.concurrency_conflict') {
    // These pages load the latest version by themselves; the interceptor's toast cannot say so.
    return 'definitions.errors.concurrency_conflict';
  }
  return error.code.startsWith('diagnosis.')
    ? error.code.replace('diagnosis.', 'diagnosis.errors.')
    : inlineApiErrorKey(error);
}

/** Required text: blanks alone do not count. */
export function requiredText(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}

/** A text that may stay empty, up to `max` characters. */
export function optionalText(max: number): FormControl<string> {
  return new FormControl('', { nonNullable: true, validators: Validators.maxLength(max) });
}

/** What the API gets for an optional field: null when nothing was filled in. */
export function textOrNull(value: string): string | null {
  return value.trim() || null;
}

/** Today as `yyyy-MM-dd` in the school's time zone, which can be a day away from the computer's. */
export function todayIn(timeZone: string): string {
  return formatAppDate(new Date(), 'date', {
    timeZone,
    dateFormat: 'yyyy-MM-dd',
    calendar: 'gregorian',
  });
}

/** For a `yyyy-MM-dd` date that cannot lie in the future. */
export function notAfter(today: () => string): ValidatorFn {
  return ({ value }) =>
    value && value > today() ? { api: { code: 'diagnosis.errors.future_date' } } : null;
}

/** For a `yyyy-MM-dd` date that cannot lie in the past. */
export function notBefore(today: () => string): ValidatorFn {
  return ({ value }) =>
    value && value < today() ? { api: { code: 'diagnosis.errors.past_date' } } : null;
}

const SCAN_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Whether a file is a PDF, JPEG or PNG. Some systems give a file no type; its extension decides then. */
function isScan({ name, type }: Pick<File, 'name' | 'type'>): boolean {
  return type ? SCAN_TYPES.includes(type) : /\.(pdf|jpe?g|png)$/i.test(name);
}

const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function isExcel({ name, type }: Pick<File, 'name' | 'type'>): boolean {
  return type ? type === EXCEL_TYPE : /\.xlsx$/i.test(name);
}

/**
 * Why a file cannot be attached to a medical diagnosis as this kind, as a message key, or null when it can. Without a
 * kind yet, only the file itself is judged. The API checks again.
 */
export function medicalFileError(
  file: Pick<File, 'name' | 'type' | 'size'>,
  kind: MedicalFileKind | null,
): string | null {
  const excel = isExcel(file);
  if (!excel && !isScan(file)) return 'diagnosis.errors.medical_files.file_type';
  if (file.size > MEDICAL_FILE_MAX_BYTES) return 'diagnosis.errors.medical_files.file_too_large';
  return excel && kind && kind !== 'AssessmentReport'
    ? 'diagnosis.errors.medical_files.excel_only_for_assessment_report'
    : null;
}

/** Why a file cannot be a scanned paper, as a message key, or null when it can. The API checks again. */
export function scanFileError(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (!isScan(file)) return 'diagnosis.errors.consent.file_type';
  return file.size > SCAN_FILE_MAX_BYTES ? 'diagnosis.errors.consent.file_too_large' : null;
}

const UPLOAD_FILE_TYPE = 'diagnosis.errors.report_uploads.file_type';

/** Why a guardian cannot send this file as a report, as a message key, or null when they can. The API checks again. */
export function reportUploadError(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (!isScan(file)) return UPLOAD_FILE_TYPE;
  return file.size > MEDICAL_FILE_MAX_BYTES
    ? 'diagnosis.errors.medical_files.file_too_large'
    : null;
}

/** As `diagnosisErrorKey`, for a guardian: not a word about staff, branches or the Excel files that staff may attach. */
export function guardianErrorKey(error: { status: number; code: string }): string | null {
  if (error.status === 404) return 'diagnosis.errors.report_uploads.not_your_child';
  return error.code === 'diagnosis.medical_files.file_type'
    ? UPLOAD_FILE_TYPE
    : diagnosisErrorKey(error);
}

/** Saves a file read through the API under its name: a plain link could not send the user's token. */
export function saveAs(document: Document, blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser reads the URL after this turn.
  setTimeout(() => URL.revokeObjectURL(url));
}

/** The list's filters as its URL carries them. */
export interface ReferralListParams {
  state?: string;
  branchId?: string;
  page?: string;
  pageSize?: string;
}

/**
 * The API query for a referrals list URL. Without a `state` a sender sees all their referrals and a Supervisor
 * the Submitted ones; `state=all` lifts that filter.
 */
export function referralQuery(mine: boolean, params: ReferralListParams): ReferralQuery {
  const known = REFERRAL_STATES.find((s) => s === params.state) ?? null;
  return {
    state: known ?? (mine || params.state === 'all' ? null : 'Submitted'),
    branchId: (!mine && params.branchId) || null,
    ...pageOf(params),
  };
}

/** The page of a list as its URL carries it, within what the API takes. */
export function pageOf(params: { page?: string; pageSize?: string }): {
  page: number;
  pageSize: number;
} {
  return {
    page: positive(params.page, 1),
    pageSize: Math.min(positive(params.pageSize, 20), 100),
  };
}

function positive(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** Labelled values and long texts on the Diagnosis pages. */
export const DX_STYLES = `
  .fields {
    display: grid;
    grid-template-columns: minmax(8rem, 11rem) 1fr;
    gap: 8px 12px;
    margin: 0;
  }
  dt {
    font-weight: 500;
    color: var(--color-text-secondary);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .text {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
`;
