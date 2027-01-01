import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HijriPipe,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  SectionTitle,
  listText,
  localPhone,
  TextLangDirective,
} from '@shared';
import { StudentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { BIRTH_FIELDS, CONTACT_FIELDS, LTR_FIELDS } from './student-form';
import { ADDRESS_FIELDS, LTR_ADDRESS_FIELDS } from './student-ui';

/** One value under its label. At most one of the ways to say it is there. */
interface Fact {
  labelKey: string;
  text?: string | null;
  /** A text of the app. */
  textKey?: string | null;
  /** An entry of the list of nationalities, which also names the countries. */
  countryId?: string | null;
  date?: string | null;
  hasHijri?: boolean;
  isLtr?: boolean;
  /** Several sentences, over the whole width. */
  isLong?: boolean;
}

interface Section {
  titleKey: string;
  facts: Fact[];
  /** A part with a title of its own. */
  part?: { titleKey: string; facts: Fact[] };
}

const plain = (name: string, text: string | null | undefined): Fact => ({
  labelKey: `students.fields.${name}`,
  text,
  isLtr: LTR_FIELDS.includes(name),
});
const long = (name: string, text: string | null | undefined): Fact => ({
  ...plain(name, text),
  isLong: true,
});
const day = (name: string, date: string | null | undefined): Fact => ({
  labelKey: `students.fields.${name}`,
  date,
});
const own = (name: string, textKey: string | null): Fact => ({
  labelKey: `students.fields.${name}`,
  textKey,
});

/**
 * The personal data of a student to be read, in the sections of its form (`StudentPersonalFields`). What is marked `action` stands
 * beside the first title.
 */
@Component({
  selector: 'app-student-personal-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'has-gap' },
  imports: [
    TranslocoPipe,
    AppDatePipe,
    HijriPipe,
    LoadFailed,
    LocalNamePipe,
    SectionTitle,
    TextLangDirective,
  ],
  template: `
    @if (countries.failed()) {
      <app-load-failed (retry)="countries.reload()" />
    }
    @for (section of sections(); track section.titleKey) {
      @let title = section.titleKey | transloco;
      <section class="card">
        <div class="title">
          <h2 class="card-title" [appSectionTitle]="title">{{ title }}</h2>
          @if ($first) {
            <ng-content select="[action]" />
          }
        </div>
        @for (part of [section, section.part]; track $index) {
          @if (part) {
            @if ($index) {
              <h3>{{ part.titleKey | transloco }}</h3>
            }
            <dl>
              @for (fact of part.facts; track fact.labelKey) {
                <div [class.long]="fact.isLong">
                  <dt>{{ fact.labelKey | transloco }}</dt>
                  <dd>
                    @if (fact.text) {
                      <bdi [attr.dir]="fact.isLtr ? 'ltr' : null">{{ fact.text }}</bdi>
                    } @else if (fact.textKey) {
                      {{ fact.textKey | transloco }}
                    } @else if (fact.countryId) {
                      <!-- Empty until the names are there: a dash would say that nothing is recorded. -->
                      @if (countries.failed()) {
                        {{ 'audit.nameUnavailable' | transloco }}
                      } @else if (countries.value()) {
                        <bdi>{{
                          (country(fact.countryId) | localName) || ('audit.gone' | transloco)
                        }}</bdi>
                      }
                    } @else if (fact.date) {
                      <bdi>{{ fact.date | appDate }}</bdi>
                      @if (fact.hasHijri) {
                        <small class="muted">{{ fact.date | hijri }}</small>
                      }
                    } @else {
                      —
                    }
                  </dd>
                </div>
              }
            </dl>
          }
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
    }
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block-end: 12px;
    }
    .card-title {
      margin: 0;
    }
    h3 {
      margin: 16px 0 12px;
      font-size: 14px;
    }
    dl {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(13rem, 100%), 1fr));
      gap: 16px;
      margin: 0;
    }
    .long {
      grid-column: 1 / -1;
    }
    dt {
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    small {
      display: block;
    }
  `,
})
export class StudentPersonalText {
  private readonly api = inject(StudentsApi);
  private readonly language = inject(LanguageService);
  readonly student = input.required<StudentDetails>();

  private readonly countryIds = computed(() => {
    const { nationalityId, birthCountryId } = this.student();
    return [...new Set([nationalityId, birthCountryId])].filter((id) => !!id).join();
  });
  /** By their ids, as the history has them: the list to choose from leaves out what is no longer active. */
  protected readonly countries = Loaded.following(() =>
    this.countryIds() ? this.api.listNames(this.countryIds().split(',')) : null,
  );
  protected readonly sections = computed(() => this.sectionsOf(this.student()));

  protected country(id: string) {
    return this.countries.value()?.find((country) => country.id === id);
  }

  private sectionsOf(s: StudentDetails): Section[] {
    const { passport, social, noor, address } = s;
    const hasFriends = social?.hasFriendsOfSameAge ?? null;
    return [
      {
        titleKey: 'students.sections.name',
        facts: [plain('nameAr', s.fullNameAr), { ...plain('nameEn', s.fullNameEn), isLtr: true }],
      },
      {
        titleKey: 'students.sections.identity',
        facts: [
          own('gender', s.gender && `profile.${s.gender.toLowerCase()}`),
          { labelKey: 'students.fields.nationality', countryId: s.nationalityId },
          own('idType', s.idType && `students.idTypes.${s.idType}`),
          { ...plain('idNumber', s.idNumber), isLtr: true },
          day('idIssueDate', s.idIssueDate),
          day('idExpiryDate', s.idExpiryDate),
          { ...day('dateOfBirth', s.dateOfBirth), hasHijri: true },
          { labelKey: 'students.fields.birthCountry', countryId: s.birthCountryId },
          ...BIRTH_FIELDS.map((name) => plain(name, s[name])),
          own('primaryLanguage', s.primaryLanguage && `students.languages.${s.primaryLanguage}`),
          ...(s.primaryLanguage === 'Other'
            ? [plain('primaryLanguageOther', s.primaryLanguageOther)]
            : []),
        ],
      },
      {
        titleKey: 'students.sections.passport',
        facts: [
          plain('passportNumber', passport?.number),
          plain('passportIssuePlace', passport?.issuePlace),
          day('passportIssueDate', passport?.issueDate),
          day('passportExpiryDate', passport?.expiryDate),
        ],
      },
      {
        titleKey: 'students.sections.contact',
        facts: CONTACT_FIELDS.map((name) =>
          plain(name, name === 'mobile' ? localPhone(s.mobile) : s[name]),
        ),
        part: {
          titleKey: 'students.sections.address',
          facts: ADDRESS_FIELDS.map((name) => ({
            labelKey: `students.address.${name}`,
            text: address?.[name],
            isLtr: LTR_ADDRESS_FIELDS.includes(name),
          })),
        },
      },
      {
        titleKey: 'students.sections.noor',
        facts: [
          plain('noorUsername', noor?.username),
          plain('noorEducationOffice', noor?.educationOffice),
          plain('noorStudySystem', noor?.studySystem),
          plain('noorFileStatus', noor?.fileStatus),
          plain('noorRecordStatus', noor?.recordStatus),
        ],
      },
      {
        titleKey: 'students.sections.social',
        facts: [
          plain('livesWith', social?.livesWith),
          plain('siblingOrder', social?.siblingOrder?.toString()),
          plain('priorSchooling', s.priorSchooling),
          plain(
            'leisureActivities',
            listText(social?.leisureActivities ?? [], this.language.code()),
          ),
          plain('researcherName', social?.researcherName),
          day('researchDate', social?.researchDate),
          own(
            'hasFriendsOfSameAge',
            hasFriends === null ? null : `students.${hasFriends ? 'yes' : 'no'}`,
          ),
          long('previousEnvironment', social?.previousEnvironment),
          long('currentEnvironment', social?.currentEnvironment),
          long('interestsAndHobbies', social?.interestsAndHobbies),
          long('guardianObservations', social?.guardianObservations),
          long('socialWorkerObservations', social?.socialWorkerObservations),
          long('notes', s.notes),
        ],
      },
    ];
  }
}
