import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  inject,
  input,
} from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Tag, TagTone, ageInWords, localName, localText, listNames, joinNames } from '@shared';
import { IepEntry, IepPerson, IepStatus, IepStudent, IepText } from '../data-access/models';
import { IepReviewGoal } from '../data-access/review-models';

/** The English name in English when there is one. */
export const personName = (who: Pick<IepPerson, 'fullName' | 'fullNameEn'>, lang: string): string =>
  (lang === 'en' && who.fullNameEn) || who.fullName;

/** A value in a sentence that is put together in code: the words around it do not move it, as with `<bdi>`. */
export const isolated = (value: string | number): string => `\u2068${value}\u2069`;

/** `{{ 'iep.next.link' | transloco: { start: (iep.startDate | appDate | iepIsolated) } }}`: the same in a template. */
@Pipe({ name: 'iepIsolated' })
export class IepIsolatedPipe implements PipeTransform {
  transform(value: string): string {
    return isolated(value);
  }
}

/** Brings a place on a long page into view, with the focus on it. */
export function leadTo(place: HTMLElement | null | undefined): void {
  place?.focus({ preventScroll: true });
  place?.scrollIntoView?.({ block: 'center' });
}

/** `{{ objective.responsible | iepPerson }}` */
@Pipe({ name: 'iepPerson', pure: false })
export class IepPersonPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(who: Pick<IepPerson, 'fullName' | 'fullNameEn'> | null | undefined): string {
    return who ? personName(who, this.language.code()) : '—';
  }
}

/** `{{ iep.ageInMonths | iepAge }}`: "4 years and 2 months". */
@Pipe({ name: 'iepAge', pure: false })
export class IepAgePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform(months: number): string {
    return ageInWords(months, this.language.code(), this.transloco.translate('iep.newborn'));
  }
}

/** The English name of a student in English when there is one. */
export const studentName = (
  { fullNameAr, fullNameEn }: Pick<IepStudent, 'fullNameAr' | 'fullNameEn'>,
  lang: string,
): string => (lang === 'en' && fullNameEn) || fullNameAr;

/** `{{ student | iepStudentName }}` */
@Pipe({ name: 'iepStudentName', pure: false })
export class IepStudentNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(student: Pick<IepStudent, 'fullNameAr' | 'fullNameEn'>): string {
    return studentName(student, this.language.code());
  }
}

/** A student's name and number, where only text can stand. The marks around the number do what `<bdi dir="ltr">` does. */
export function studentLine(student: IepStudent, lang: string): string {
  return `${studentName(student, lang)} · \u2066${student.studentNumber}\u2069`;
}

/** `{{ iep.student | iepStudentLine }}`: for a title bar. */
@Pipe({ name: 'iepStudentLine', pure: false })
export class IepStudentLinePipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(student: IepStudent): string {
    return studentLine(student, this.language.code());
  }
}

/** `{{ objective.condition | iepText }}`: in the current language, or in the other when it is written in that one only. */
@Pipe({ name: 'iepText', pure: false })
export class IepTextPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(text: IepText | null | undefined): string {
    return localText(this.language.code(), text);
  }
}

/** `<app-sentence [names]="objective.sourceDiagnoses | iepNames" />`: "Autism and Down syndrome". */
@Pipe({ name: 'iepNames', pure: false })
export class IepNamesPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(entries: readonly Pick<IepEntry, 'nameAr' | 'nameEn'>[]): string {
    const lang = this.language.code();
    return listNames(
      entries.map((e) => localName(lang, e.nameAr, e.nameEn)),
      lang,
    );
  }
}

/** `<app-sentence [names]="decision.goal | iepGoal" />`: "Academic - Arabic language", as the history names it. */
@Pipe({ name: 'iepGoal', pure: false })
export class IepGoalPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform({ domain, subject }: IepReviewGoal): string {
    const lang = this.language.code();
    return joinNames(
      (subject ? [domain, subject] : [domain]).map((e) => localName(lang, e.nameAr, e.nameEn)),
      ' - ',
    );
  }
}

const TONES: Record<IepStatus, TagTone> = {
  Draft: 'neutral',
  Active: 'success',
  Completed: 'information',
  Cancelled: 'problem',
};

/** The status of an IEP as a coloured tag. */
@Component({
  selector: 'app-iep-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{ 'iep.statuses.' + status() | transloco }}</app-tag>`,
})
export class IepStatusTag {
  readonly status = input.required<IepStatus>();
  protected readonly tone = computed(() => TONES[this.status()] ?? 'neutral');
}

/** Card titles with a button, labelled values and long texts on the IEP pages. */
export const IEP_STYLES = `
  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-block-end: 12px;
  }
  .title .card-title {
    margin: 0;
  }
  h3 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 700;
  }
  .fields {
    display: grid;
    grid-template-columns: minmax(8rem, 13rem) minmax(0, 1fr);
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
  @media (max-width: 600px) {
    .fields {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    dd,
    dd.text {
      margin-block-end: 12px;
    }
  }
`;

/** One of several things in a card, such as a service, with its form or its buttons. */
export const IEP_ITEM_STYLES = `
  :host {
    display: block;
    padding-block: 12px;
  }
  :host + :host {
    border-block-start: 1px solid var(--color-border);
  }
  h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-block-start: 12px;
  }
  .form,
  .alert {
    margin-block-start: 12px;
  }
`;
