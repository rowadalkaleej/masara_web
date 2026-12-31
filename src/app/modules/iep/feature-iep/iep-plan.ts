import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  BarAction,
  HasUnsavedChanges,
  LocalNamePipe,
  PageHeader,
  SectionList,
  SectionTitle,
  StudentAbovePipe,
  Tag,
  TitleActions,
  focusAfterRemoval,
} from '@shared';
import { IepStore, iepErrorKey } from '../data-access/iep.store';
import { GuardianPart, Iep } from '../data-access/models';
import { NewDrafts } from '../data-access/new-drafts';
import { DraftRefusalAlert } from '../ui/draft-refusal';
import { IepLink } from '../ui/iep-link';
import {
  IEP_STYLES,
  IepAgePipe,
  IepPersonPipe,
  IepStatusTag,
  IepStudentLinePipe,
  IepStudentNamePipe,
} from '../ui/iep-ui';
import { ProgressAverageText } from '../ui/objective-progress';
import { AccommodationsPart } from './accommodations-part';
import { ActivationCard } from './activation-card';
import { ActivationNeeds } from './activation-needs';
import { ActivationStanding } from './activation-standing';
import { AddPresentLevel } from './add-present-level';
import { CareTeamOutlet } from './care-team-outlet';
import { CarriedOverCard } from './carried-over-card';
import { ClassTimetableCard } from './class-timetable-card';
import { EndCard } from './end-card';
import { EndActions } from './end-actions';
import { GoalsCard } from './goals-card';
import { GuardianViewCard } from './guardian-view-card';
import { HistoryCard } from './history-card';
import { ABOUT_TITLE, ADD_OBJECTIVE_TITLE } from './iep-titles';
import { NoteCard } from './note-card';
import { ObjectiveAdder } from './objective-adder';
import { OptionalSections } from './optional-sections';
import { PlacementCard } from './placement-card';
import { PrepareNext } from './prepare-next';
import { PresentLevelEditor } from './present-level-editor';
import { ReportsCard } from './reports-card';
import { ReviewsCard } from './reviews-card';
import { ServicesPart } from './services-part';
import { SessionFormsCard } from './session-forms-card';
import { SessionsCard } from './sessions-card';
import { SettingsCard } from './settings-card';
import { TeamMeetingCard } from './team-meeting-card';

/**
 * The plan itself: its end when that is near or past, what it is, what came from the IEP before it, what its activation needs or what the guardian sees, the
 * present level, the goals with their objectives, the services, the sessions, the progress reports, the accommodations, the placement, the session forms, the class
 * timetable, the optional sections, the medical texts, the care team, the reviews, the team meeting, the settings, the notes and the history.
 * Each part is edited where it stands and saved by itself, by whoever the API lets change it.
 */
@Component({
  selector: 'app-iep-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    StudentAbovePipe,
    IepStudentNamePipe,
    AppDatePipe,
    LocalNamePipe,
    IepAgePipe,
    IepPersonPipe,
    IepStatusTag,
    IepStudentLinePipe,
    AccommodationsPart,
    ActivationCard,
    ActivationNeeds,
    AddPresentLevel,
    CareTeamOutlet,
    CarriedOverCard,
    ClassTimetableCard,
    DraftRefusalAlert,
    EndCard,
    GoalsCard,
    GuardianViewCard,
    HistoryCard,
    IepLink,
    NoteCard,
    OptionalSections,
    PlacementCard,
    PrepareNext,
    PresentLevelEditor,
    ProgressAverageText,
    ReportsCard,
    ReviewsCard,
    ServicesPart,
    SessionFormsCard,
    SessionsCard,
    SettingsCard,
    Tag,
    TeamMeetingCard,
    MatButton,
    SectionList,
    SectionTitle,
    TitleActions,
  ],
  providers: [ActivationStanding, EndActions, ObjectiveAdder],
  template: `
    @let i = iep();
    <app-page-header
      [title]="'iep.title' | transloco"
      [subtitle]="i.student | iepStudentLine"
      [above]="
        i.student.id
          | studentAbove
            : (i.student | iepStudentName)
            : [{ labelKey: 'iep.list.title', link: ['/iep/students', i.student.id] }]
      "
    >
      <app-title-actions
        actions
        [inBar]="actions()"
        [inMenu]="end.actions()"
        [inMenuLabelKey]="end.menuKey()"
        [room]="3"
      />
    </app-page-header>
    @if (store.error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <app-draft-refusal [refusal]="drafts.refusal()" />

    <app-section-list>
      <app-activation-needs before />
      <app-end-card [class.above]="i.ended || i.ending" [iep]="i" />
      <section class="card facts">
        <h2
          class="card-title"
          tabindex="-1"
          [id]="titles.about"
          [appSectionTitle]="'iep.about' | transloco"
        >
          {{ 'iep.about' | transloco }}
        </h2>
        <dl class="fields">
          <dt>{{ 'iep.status' | transloco }}</dt>
          <dd><app-iep-status [status]="i.status" /></dd>
          @if (i.status === 'Draft') {
            <dt>{{ 'iep.activateBy' | transloco }}</dt>
            <dd class="activate-by">
              <strong
                ><bdi>{{ i.activateBy | appDate }}</bdi></strong
              >
              <span class="muted">{{ 'iep.activateByHint' | transloco }}</span>
            </dd>
          }
          @if (i.startDate) {
            <dt>{{ 'iep.startDate' | transloco }}</dt>
            <dd>
              <bdi>{{ i.startDate | appDate }}</bdi>
            </dd>
            <dt>{{ 'iep.endDate' | transloco }}</dt>
            <dd>
              <bdi>{{ i.endDate | appDate }}</bdi>
            </dd>
          }
          @if (i.progress?.of) {
            <dt>{{ 'iep.progress.title' | transloco }}</dt>
            <dd><app-progress-average [average]="i.progress" /></dd>
          }
          <dt>{{ 'iep.createdAt' | transloco }}</dt>
          <dd>
            <bdi>{{ i.createdAt | appDate }}</bdi> ·
            <a [routerLink]="['/diagnosis/educational-diagnoses', i.educationalDiagnosisId]">{{
              'iep.openDiagnosis' | transloco
            }}</a>
          </dd>
          <dt>{{ 'iep.age' | transloco }}</dt>
          <dd>
            {{ i.ageInMonths | iepAge }} <span class="muted">{{ 'iep.ageHint' | transloco }}</span>
          </dd>
          <dt>{{ 'iep.ageRange' | transloco }}</dt>
          <dd>
            {{ i.ageRange ? (i.ageRange | localName) : ('iep.setUp.noRange' | transloco) }}
            @if (i.ageRange?.isChosen) {
              <app-tag>{{ 'iep.ageRangeChosen' | transloco }}</app-tag>
            }
          </dd>
          <dt>{{ 'iep.template' | transloco }}</dt>
          <dd>
            {{ i.template | localName }}
            @if (i.status === 'Active' && i.canEdit) {
              <p class="muted">{{ 'iep.templateStays' | transloco }}</p>
              @if (i.canPrepareNext) {
                <app-prepare-next />
              }
            }
          </dd>
          @if (i.preparedFrom; as from) {
            <dt>{{ 'iep.next.preparedFrom' | transloco }}</dt>
            <dd><app-iep-link [iep]="from" /></dd>
          }
        </dl>
      </section>
      <app-carried-over-card [class.block]="i.carriedOver" [iep]="i" />
      <app-activation-card [class.block]="i.canActivate" [iep]="i" />
      @if (i.guardianView; as view) {
        <app-guardian-view-card class="block" [view]="view" [status]="i.status" />
      }

      <section class="card block">
        <h2 class="card-title" [appSectionTitle]="'iep.presentLevel.title' | transloco">
          {{ 'iep.presentLevel.title' | transloco }}
        </h2>
        @if (guardianReads('PresentLevel')) {
          <p class="muted read-by">{{ 'iep.presentLevel.guardianReads' | transloco }}</p>
        }
        @for (level of i.presentLevel; track level.id) {
          <app-present-level-editor [level]="level" [canEdit]="i.canEdit" />
        } @empty {
          <p class="muted">{{ 'iep.presentLevel.empty' | transloco }}</p>
        }
        @if (i.canEdit) {
          <app-add-present-level [levels]="i.presentLevel" />
        }
      </section>

      <div>
        <app-goals-card
          class="block"
          kind="academic"
          [goals]="i.academicServices"
          [members]="i.careTeam"
        />
        <app-goals-card
          class="block"
          kind="skills"
          [goals]="i.skillServices"
          [members]="i.careTeam"
        />
        @if (adder.chosen(); as chosen) {
          @if (chosen.length) {
            <div class="card chosen">
              <span role="status">{{ 'iep.offer.chosen' | transloco: { n: chosen.length } }}</span>
              <button matButton="filled" type="button" (click)="adder.pick(chosen)">
                {{ 'iep.offer.openForChosen' | transloco }}
              </button>
              <button matButton="outlined" type="button" (click)="adder.write(chosen)">
                {{ 'iep.ownText.writeForChosen' | transloco }}
              </button>
              <button matButton type="button" data-removes="chosen" (click)="adder.clear()">
                {{ 'iep.offer.clear' | transloco }}
              </button>
            </div>
          }
        }
      </div>
      @if (i.canAddObjective) {
        <section class="card block add">
          <h2
            class="card-title"
            tabindex="-1"
            [id]="titles.addObjective"
            [appSectionTitle]="'iep.offer.title' | transloco"
          >
            {{ 'iep.offer.title' | transloco }}
          </h2>
          <p class="muted">{{ 'iep.offer.addHint' | transloco }}</p>
          <div class="actions">
            <button
              matButton="outlined"
              type="button"
              data-after-removal="add"
              data-removal-list="chosen"
              (click)="adder.pick()"
            >
              {{ 'iep.offer.fromCatalog' | transloco }}
            </button>
            <button matButton="outlined" type="button" (click)="adder.write()">
              {{ 'iep.ownText.writeForDomain' | transloco }}
            </button>
          </div>
        </section>
      }

      <app-services-part class="block" [iep]="i" />
      <!-- A Draft has no sessions, and one that was cancelled never had any. -->
      @if (i.startDate) {
        <app-sessions-card class="block" [iep]="i" />
        <app-reports-card class="block" [iep]="i" />
      }
      <app-accommodations-part class="block" [iep]="i" />
      <app-placement-card class="block" [placement]="i.placement" [canEdit]="i.canEdit" />
      <app-session-forms-card class="block" [forms]="i.sessionForms" [canEdit]="i.canEdit" />
      <app-class-timetable-card class="block" [iep]="i" />
      <app-optional-sections class="block" [iep]="i" />
      <app-note-card
        class="block"
        kind="staff-note"
        [aboutKey]="
          'iep.notes.staff-note.' +
          (i.canEdit ? 'aboutForWriter' : 'about') +
          (guardianReads('MedicalInformation') ? 'WithGuardian' : '')
        "
        [text]="i.services.medicalSupport.staffNote"
        [canEdit]="i.canEdit"
      />
      <!-- The answer has it only for who may read it. For everyone else the page does not say that it exists. -->
      @if (i.services.medicalSupport.medications; as medications) {
        <app-note-card
          class="block"
          kind="medications"
          [aboutKey]="
            'iep.notes.medications.' +
            (guardianReads('MedicalInformation') ? 'aboutWithGuardian' : 'about')
          "
          [text]="medications.text"
          [canEdit]="i.canEdit"
        />
      }

      @if (teamError(); as e) {
        <div class="alert alert-danger team-error" role="alert">{{ e | transloco }}</div>
      }
      <!-- It is the care team that the student has today, and it can be changed there. -->
      @if (!i.ended) {
        <app-care-team-outlet
          class="block"
          [studentId]="i.student.id"
          [readAgainOn]="teamReads()"
          (changed)="teamChanged()"
          (outdated)="teamOutdated($event)"
        />
      }
      @if (i.careTeam.length) {
        <section class="card block responsible">
          <h2 class="card-title" [appSectionTitle]="'iep.careTeam.responsible' | transloco">
            {{ 'iep.careTeam.responsible' | transloco }}
          </h2>
          <ul>
            @for (m of i.careTeam; track m.user.id) {
              <li>
                <span>{{ m.user | iepPerson }}</span>
                <span class="muted">
                  {{ 'iep.careTeam.objectives' | transloco }}:
                  <bdi>{{ m.responsibleFor }}</bdi>
                </span>
                @if (!i.ended && !m.hasAccess) {
                  <app-tag tone="waiting">{{ 'iep.careTeam.noAccess' | transloco }}</app-tag>
                }
              </li>
            }
          </ul>
        </section>
      }

      @if (i.reviews.items.length || i.reviews.canRecord) {
        <app-reviews-card class="block" [iep]="i" />
      }
      @if (i.teamMeeting || i.canEdit) {
        <app-team-meeting-card class="block" [iep]="i" />
      }
      <app-settings-card
        class="block"
        [settings]="i.settings"
        [canEdit]="i.canEdit"
        [isDraft]="i.status === 'Draft'"
        [sections]="i.sections"
      />
      <app-note-card
        class="block"
        kind="family-priorities"
        [aboutKey]="
          guardianReads('FamilyPriorities') ? 'iep.notes.family-priorities.guardianReads' : ''
        "
        [text]="i.familyPriorities"
        [canEdit]="i.canEdit"
      />
      <app-note-card
        class="block"
        kind="student-views"
        [aboutKey]="guardianReads('StudentViews') ? 'iep.notes.student-views.guardianReads' : ''"
        [text]="i.studentViews"
        [canEdit]="i.canEdit"
      />
      <app-history-card
        class="block"
        [iepId]="i.id"
        [version]="i.version"
        [readAgainOn]="store.dayChanges()"
        [canPrint]="i.canPrint"
      />
    </app-section-list>
  `,
  styles: [
    IEP_STYLES,
    `
      .block {
        display: block;
        margin-block-start: 16px;
      }
      .above {
        display: block;
        margin-block-end: 16px;
      }
      /* In sight while points are ticked further up. */
      .chosen {
        position: sticky;
        inset-block-end: 0;
        z-index: 1;
        margin-block-start: 16px;
        border-color: var(--color-primary);
      }
      .chosen,
      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .add p,
      .read-by {
        margin: 0 0 12px;
      }
      .activate-by {
        display: flex;
        flex-wrap: wrap;
        gap: 0 8px;
      }
      dd p {
        margin: 4px 0 0;
      }
      dd app-prepare-next {
        display: block;
        margin-block-start: 8px;
      }
      .team-error {
        margin-block: 16px 0;
      }
      ul {
        display: grid;
        gap: 8px;
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
      }
    `,
  ],
})
export class IepPlan implements HasUnsavedChanges {
  protected readonly store = inject(IepStore);
  protected readonly adder = inject(ObjectiveAdder);
  protected readonly drafts = inject(NewDrafts);
  protected readonly end = inject(EndActions);

  readonly iep = input.required<Iep>();
  protected readonly titles = { about: ABOUT_TITLE, addObjective: ADD_OBJECTIVE_TITLE };

  /** What the title bar has a button for. The way to the diagnosis stays there on a phone, and the last of four is in the menu on a desktop. */
  protected readonly actions = computed<BarAction[]>(() => {
    const { id, student, canEdit, canSwitchTemplate, canPrint, canPrepareNext } = this.iep();
    const all: (BarAction | false)[] = [
      {
        key: 'diagnosis',
        labelKey: 'iep.diagnosisPage',
        link: ['/diagnosis/students', student.id],
      },
      canEdit && {
        key: 'set-up',
        labelKey: canSwitchTemplate ? 'iep.changeRangeOrTemplate' : 'iep.changeRange',
        link: ['/iep/ieps', id, 'set-up'],
      },
      canPrint && {
        key: 'print',
        labelKey: 'iep.print.print',
        link: ['/iep/ieps', id, 'print'],
      },
      canPrepareNext && {
        key: 'next',
        labelKey: 'iep.next.prepare.open',
        isDisabled: this.drafts.making() || this.store.busy(),
        run: () => void this.drafts.prepareNext(id, () => this.store.refresh()),
      },
    ];
    return all.filter((action) => action !== false);
  });

  /** Whether a part is shown to the guardian now. The medical information is the note for staff and the medications. */
  protected guardianReads(part: GuardianPart): boolean {
    const view = this.iep().guardianView;
    return !!view?.parts.includes(part) && view.isCancelledShown !== false;
  }

  /** Raised to have the care team read again. */
  protected readonly teamReads = signal(0);
  protected readonly teamError = signal<string | null>(null);

  private readonly endCard = viewChildren(EndCard);
  private readonly carriedOver = viewChildren(CarriedOverCard);
  private readonly activation = viewChildren(ActivationCard);
  private readonly guardianView = viewChildren(GuardianViewCard);
  private readonly reviews = viewChildren(ReviewsCard);
  private readonly teamMeeting = viewChildren(TeamMeetingCard);
  private readonly goals = viewChildren(GoalsCard);
  private readonly newLevels = viewChildren(AddPresentLevel);
  private readonly levels = viewChildren(PresentLevelEditor);
  private readonly notes = viewChildren(NoteCard);
  private readonly services = viewChildren(ServicesPart);
  private readonly sessions = viewChildren(SessionsCard);
  private readonly reports = viewChildren(ReportsCard);
  private readonly accommodations = viewChildren(AccommodationsPart);
  private readonly placement = viewChildren(PlacementCard);
  private readonly timetable = viewChildren(ClassTimetableCard);
  private readonly sections = viewChildren(OptionalSections);
  private readonly settings = viewChildren(SettingsCard);

  constructor() {
    focusAfterRemoval(this.adder.chosen);
  }

  hasUnsavedChanges(): boolean {
    return [
      this.adder,
      this.end,
      ...this.endCard(),
      ...this.carriedOver(),
      ...this.activation(),
      ...this.guardianView(),
      ...this.reviews(),
      ...this.teamMeeting(),
      ...this.goals(),
      ...this.newLevels(),
      ...this.levels(),
      ...this.notes(),
      ...this.services(),
      ...this.sessions(),
      ...this.reports(),
      ...this.accommodations(),
      ...this.placement(),
      ...this.timetable(),
      ...this.sections(),
      ...this.settings(),
    ].some((part) => part.hasUnsavedChanges());
  }

  /** Who is on the team decides what the IEP says of it. */
  protected teamChanged(): void {
    this.teamError.set(null);
    this.store.refresh();
  }

  protected teamOutdated(error: ApiError): void {
    this.teamError.set(iepErrorKey(error));
    this.teamReads.update((n) => n + 1);
    this.store.refresh();
  }
}
