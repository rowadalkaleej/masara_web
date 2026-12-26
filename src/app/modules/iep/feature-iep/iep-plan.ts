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
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  LocalNamePipe,
  PageHeader,
  Tag,
  ageInWords,
  translationChanges,
} from '@shared';
import { IepStore, iepErrorKey } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe, IepStatusTag, IepStudentLinePipe } from '../ui/iep-ui';
import { CareTeamOutlet } from './care-team-outlet';
import { GoalsCard } from './goals-card';
import { HistoryCard } from './history-card';
import { NoteCard } from './note-card';
import { PresentLevelEditor } from './present-level-editor';
import { SettingsCard } from './settings-card';

/**
 * The plan itself: what it is, the present level, the services with their objectives, the care team, the settings, the
 * notes and the history. Each part is edited where it stands and saved by itself, by whoever the API lets change it.
 */
@Component({
  selector: 'app-iep-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AppDatePipe,
    LocalNamePipe,
    IepPersonPipe,
    IepStatusTag,
    IepStudentLinePipe,
    CareTeamOutlet,
    GoalsCard,
    HistoryCard,
    NoteCard,
    PresentLevelEditor,
    SettingsCard,
    Tag,
    MatButton,
  ],
  template: `
    @let i = iep();
    <app-page-header [title]="'iep.title' | transloco" [subtitle]="i.student | iepStudentLine">
      <div actions>
        <a matButton="outlined" [routerLink]="['/diagnosis/students', i.student.id]">{{
          'iep.diagnosisPage' | transloco
        }}</a>
        @if (i.canEdit) {
          <a matButton="outlined" [routerLink]="['/iep/ieps', i.id, 'set-up']">{{
            (i.canSwitchTemplate ? 'iep.changeRangeOrTemplate' : 'iep.changeRange') | transloco
          }}</a>
        }
      </div>
    </app-page-header>
    @if (store.error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }

    <section class="card facts">
      <h2 class="card-title">{{ 'iep.about' | transloco }}</h2>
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
        <dt>{{ 'iep.createdAt' | transloco }}</dt>
        <dd>
          <bdi>{{ i.createdAt | appDate }}</bdi> ·
          <a [routerLink]="['/diagnosis/educational-diagnoses', i.educationalDiagnosisId]">{{
            'iep.openDiagnosis' | transloco
          }}</a>
        </dd>
        <dt>{{ 'iep.age' | transloco }}</dt>
        <dd>
          {{ age() }} <span class="muted">{{ 'iep.ageHint' | transloco }}</span>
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
          }
        </dd>
      </dl>
    </section>

    <section class="card">
      <h2 class="card-title">{{ 'iep.presentLevel.title' | transloco }}</h2>
      @for (level of i.presentLevel; track level.id) {
        <app-present-level-editor [level]="level" [canEdit]="i.canEdit" />
      } @empty {
        <p class="muted">{{ 'iep.presentLevel.empty' | transloco }}</p>
      }
    </section>

    <app-goals-card class="block" kind="academic" [goals]="i.academicServices" [team]="team()" />
    <app-goals-card class="block" kind="skills" [goals]="i.skillServices" [team]="team()" />

    @if (teamError(); as e) {
      <div class="alert alert-danger team-error" role="alert">{{ e | transloco }}</div>
    }
    <app-care-team-outlet
      class="block"
      [studentId]="i.student.id"
      [readAgainOn]="teamReads()"
      (changed)="teamChanged()"
      (outdated)="teamOutdated($event)"
    />
    @if (i.careTeam.length) {
      <section class="card block responsible">
        <h2 class="card-title">{{ 'iep.careTeam.responsible' | transloco }}</h2>
        <ul>
          @for (m of i.careTeam; track m.user.id) {
            <li>
              <span>{{ m.user | iepPerson }}</span>
              <span class="muted">
                {{ 'iep.careTeam.objectives' | transloco }}:
                <bdi>{{ m.responsibleFor }}</bdi>
              </span>
              @if (!m.hasAccess) {
                <app-tag tone="warning">{{ 'iep.careTeam.noAccess' | transloco }}</app-tag>
              }
            </li>
          }
        </ul>
      </section>
    }

    <app-settings-card class="block" [settings]="i.settings" [canEdit]="i.canEdit" />
    <app-note-card
      class="block"
      kind="family-priorities"
      [text]="i.familyPriorities"
      [canEdit]="i.canEdit"
    />
    <app-note-card
      class="block"
      kind="student-views"
      [text]="i.studentViews"
      [canEdit]="i.canEdit"
    />
    <app-history-card class="block" [iepId]="i.id" [version]="i.version" />
  `,
  styles: [
    IEP_STYLES,
    `
      .block {
        display: block;
        margin-block-start: 16px;
      }
      .activate-by {
        display: flex;
        flex-wrap: wrap;
        gap: 0 8px;
      }
      dd p {
        margin: 4px 0 0;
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
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly store = inject(IepStore);

  readonly iep = input.required<Iep>();

  /** Raised to have the care team read again. */
  protected readonly teamReads = signal(0);
  protected readonly teamError = signal<string | null>(null);
  protected readonly team = computed(() => new Set(this.iep().careTeam.map((m) => m.user.id)));
  protected readonly age = computed(() => {
    this.translations();
    return ageInWords(
      this.iep().ageInMonths,
      this.language.code(),
      this.transloco.translate('iep.newborn'),
    );
  });

  private readonly levels = viewChildren(PresentLevelEditor);
  private readonly notes = viewChildren(NoteCard);
  private readonly settings = viewChildren(SettingsCard);

  hasUnsavedChanges(): boolean {
    return [...this.levels(), ...this.notes(), ...this.settings()].some((part) =>
      part.hasUnsavedChanges(),
    );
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
