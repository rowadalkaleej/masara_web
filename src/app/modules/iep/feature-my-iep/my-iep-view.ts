import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  appDateText,
  localText,
  translationChanges,
  unitText,
  TextLangDirective,
  Sentence,
  listNames,
  personName,
} from '@shared';
import {
  GuardianAccommodation,
  GuardianIep,
  GuardianProvider,
  GuardianService,
} from '../data-access/guardian-models';
import { IepTextPipe, isolated } from '../ui/iep-ui';
import { sessionsText } from '../ui/setting-text';
import { MyIepSessions } from './my-iep-sessions';
import { MyObjective } from './my-objective';
import { MyProgress } from './my-progress';

/**
 * One IEP of a child for their guardian, in plain words: how it stands, where the child is and what matters to them, then the goals,
 * what the family can do, and how the school helps. What the answer does not have, or has empty, is not on the page.
 */
@Component({
  selector: 'app-my-iep-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'has-gap' },
  imports: [
    TranslocoPipe,
    IepTextPipe,
    MatIcon,
    MyIepSessions,
    MyObjective,
    MyProgress,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let i = iep();
    <p class="card standing"><app-sentence [text]="standing()" /></p>
    @if (isEmpty() && hasSessions() === false) {
      <p class="card empty">{{ 'iep.myIep.nothingInIt' | transloco }}</p>
    }

    @if (i.presentLevel?.length) {
      <section class="card present-level">
        <h2 class="card-title">{{ 'iep.myIep.presentLevel.title' | transloco }}</h2>
        @for (level of i.presentLevel; track $index) {
          <h3>
            <bdi>{{ level.domain | iepText }}</bdi>
          </h3>
          @for (part of levelTexts; track part) {
            @if (level[part] | iepText; as text) {
              <h4>{{ 'iep.myIep.presentLevel.' + part | transloco }}</h4>
              <p class="written">
                <bdi>{{ text }}</bdi>
              </p>
            }
          }
        }
      </section>
    }

    @if (i.familyPriorities; as text) {
      <section class="card family-priorities">
        <h2 class="card-title">{{ 'iep.myIep.familyPriorities' | transloco }}</h2>
        <p class="written">
          <bdi>{{ text }}</bdi>
        </p>
      </section>
    }

    @if (i.studentViews; as text) {
      <section class="card student-views">
        <h2 class="card-title">{{ 'iep.myIep.studentViews' | transloco }}</h2>
        <p class="written">
          <bdi>{{ text }}</bdi>
        </p>
      </section>
    }

    @if (i.goalsAndObjectives?.length) {
      <section class="card goals">
        <h2 class="card-title">{{ 'iep.myIep.goals.title' | transloco }}</h2>
        @if (hasRating()) {
          <p class="muted">{{ 'iep.myIep.goals.rating' | transloco }}</p>
        }
        @for (g of i.goalsAndObjectives; track $index) {
          <h3>
            <bdi>{{ g.subject ?? g.domain | iepText }}</bdi>
          </h3>
          @for (o of g.objectives; track $index) {
            <app-my-objective [objective]="o" [hasEnded]="hasEnded()" />
          }
        }
      </section>
    }

    @if (i.progress; as p) {
      @if (p.goals.length) {
        <app-my-progress
          class="card"
          [progress]="p"
          [hasEnded]="hasEnded()"
          [explainsRating]="!hasRating()"
        />
      }
    }

    @if (i.familyRole; as f) {
      <section class="card family">
        <h2 class="card-title">{{ 'iep.myIep.family.title' | transloco }}</h2>
        @if (f.practices.length) {
          <ul>
            @for (p of f.practices; track $index) {
              <li>
                <strong
                  ><bdi>{{ p.objective | iepText }}</bdi></strong
                >
                <p class="written">
                  <bdi>{{ p.instruction | iepText }}</bdi>
                </p>
              </li>
            }
          </ul>
        }
        @if (f.guidance) {
          <h3>{{ 'iep.myIep.family.guidance' | transloco }}</h3>
          <p class="written">
            <bdi>{{ f.guidance }}</bdi>
          </p>
        }
        @if (f.contactHow || f.contactHowOften) {
          <h3>{{ 'iep.myIep.family.contact' | transloco }}</h3>
          @for (text of [f.contactHow, f.contactHowOften]; track $index) {
            @if (text) {
              <p>
                <bdi>{{ text }}</bdi>
              </p>
            }
          }
        }
      </section>
    }

    @if (i.services?.length) {
      <section class="card services">
        <h2 class="card-title">{{ 'iep.myIep.services.title' | transloco }}</h2>
        <ul>
          @for (s of i.services; track $index) {
            <li>
              <strong
                ><bdi>{{ s.service | iepText }}</bdi></strong
              >
              <p>
                {{ 'iep.myIep.services.with' | transloco }}
                <bdi>{{ nameOf(s.provider) }}</bdi>
              </p>
              <p><app-sentence [text]="sessionsOf(s)" /></p>
              @if (daysOf(s); as days) {
                <p>{{ days }}</p>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (i.supportServices?.length) {
      <section class="card support">
        <h2 class="card-title">{{ 'iep.myIep.support.title' | transloco }}</h2>
        <ul>
          @for (s of i.supportServices; track $index) {
            <li>
              <strong
                ><bdi>{{ s.service | iepText }}</bdi></strong
              >
              <p class="written">
                {{ 'iep.myIep.support.goal' | transloco }} <bdi>{{ s.goal }}</bdi>
              </p>
              <p class="written">
                {{ 'iep.myIep.support.activities' | transloco }} <bdi>{{ s.activities }}</bdi>
              </p>
              @if (s.outsideCentre) {
                <p>
                  {{ 'iep.myIep.support.outsideCentre' | transloco }}
                  <bdi>{{ s.outsideCentre }}</bdi>
                </p>
              }
              @if (daysOf(s); as days) {
                <p>{{ days }}</p>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (i.accommodations?.length) {
      <section class="card accommodations">
        <h2 class="card-title">{{ 'iep.myIep.accommodations.title' | transloco }}</h2>
        <p class="muted">{{ 'iep.myIep.accommodations.about' | transloco }}</p>
        <ul>
          @for (a of i.accommodations; track $index) {
            <li>
              <strong
                ><bdi>{{ a.accommodation | iepText }}</bdi></strong
              >
              <p>
                {{ 'iep.accommodations.types.' + a.type | transloco }} ·
                <app-sentence [text]="subjectsOf(a)" />
              </p>
              @if (a.note) {
                <p class="written">
                  <bdi>{{ a.note }}</bdi>
                </p>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (i.placement; as p) {
      <section class="card placement">
        <h2 class="card-title">{{ 'iep.myIep.placement.title' | transloco }}</h2>
        <p>{{ 'iep.myIep.placement.' + p.kind | transloco }}</p>
        @if (p.periodsPerWeek !== null) {
          <p>
            {{ 'iep.myIep.placement.periods' | transloco }} <bdi>{{ p.periodsPerWeek }}</bdi>
          </p>
        }
        @if (p.sharedActivities) {
          <p class="written">
            {{ 'iep.myIep.placement.shared' | transloco }} <bdi>{{ p.sharedActivities }}</bdi>
          </p>
        }
      </section>
    }

    @if (i.transitionPlan; as t) {
      <section class="card transition">
        <h2 class="card-title">{{ 'iep.myIep.transition.title' | transloco }}</h2>
        <p>{{ sentence('transition.' + t.type, { on: dateText(t.expectedDate) }) }}</p>
        @if (t.actions.length) {
          <ul>
            @for (a of t.actions; track $index) {
              <li>
                <p class="written">
                  <bdi>{{ a.description }}</bdi>
                </p>
                <p class="done">
                  @if (a.isDone) {
                    <mat-icon svgIcon="check_circle" />
                    {{ 'iep.myIep.transition.done' | transloco }}
                  } @else {
                    <mat-icon svgIcon="schedule" />
                    {{
                      sentence(hasEnded() ? 'transition.notDone' : 'transition.toDo', {
                        on: dateText(a.dueDate),
                      })
                    }}
                  }
                </p>
              </li>
            }
          </ul>
        }
      </section>
    }

    @if (i.behaviourPlan?.length) {
      <section class="card behaviour">
        <h2 class="card-title">{{ 'iep.myIep.behaviour.title' | transloco }}</h2>
        <ul>
          @for (b of i.behaviourPlan; track $index) {
            <li>
              <strong class="written"
                ><bdi>{{ b.behaviour }}</bdi></strong
              >
              <p>
                {{ 'iep.myIep.behaviour.reason' | transloco }}
                {{ 'iep.myIep.behaviour.reasons.' + b.likelyReason | transloco }}
              </p>
              <p class="written">
                {{ 'iep.myIep.behaviour.instead' | transloco }}
                <bdi>{{ b.replacementBehaviour }}</bdi>
              </p>
              <p class="written">
                {{ 'iep.myIep.behaviour.whatToDo' | transloco }} <bdi>{{ b.whatToDo }}</bdi>
              </p>
              @if (b.strategies.length) {
                <p>
                  {{ 'iep.myIep.behaviour.strategies' | transloco }}
                  <app-sentence [names]="namesOf(b.strategies)" />
                </p>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (i.medicalInformation; as m) {
      <section class="card medical">
        <h2 class="card-title">{{ 'iep.myIep.medical.title' | transloco }}</h2>
        @for (part of medicalTexts; track part) {
          @if (m[part]; as text) {
            <h3>{{ 'iep.myIep.medical.' + part | transloco }}</h3>
            <p class="written">
              <bdi>{{ text }}</bdi>
            </p>
          }
        }
      </section>
    }

    @if (isOpen()) {
      <app-my-iep-sessions
        [studentId]="studentId()"
        [iepId]="i.id"
        [termId]="termId()"
        (found)="hasSessions.set($event)"
      />
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    section {
      min-inline-size: 0;
    }
    p {
      margin: 0;
    }
    .standing {
      font-weight: 500;
    }
    h3 {
      margin: 16px 0 4px;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    h4 {
      margin: 8px 0 4px;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      gap: 4px;
      padding-block: 12px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .written bdi {
      white-space: pre-wrap;
    }
    .done {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    mat-icon {
      flex: none;
      inline-size: 18px;
      block-size: 18px;
    }
  `,
})
export class MyIepView {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly dateText = appDateText();

  readonly iep = input.required<GuardianIep>();
  /** Whose child it is, and the term that the page is of: the sessions are asked for with them. */
  readonly studentId = input.required<string>();
  readonly termId = input.required<string | null>();
  /** The sessions are read once the IEP is open to read. */
  readonly isOpen = input(true);
  /** Null before that is known. */
  protected readonly hasSessions = signal<boolean | null>(null);

  protected readonly levelTexts = ['strengths', 'needs'] as const;
  protected readonly medicalTexts = ['needToKnow', 'medications'] as const;
  protected readonly hasEnded = computed(() => this.iep().status !== 'Active');
  protected readonly standing = computed(() => {
    const { status, startDate, endDate, endedOn } = this.iep();
    return this.sentence(`standing.${status}`, {
      start: this.dateText(startDate),
      end: this.dateText(endedOn ?? endDate),
    });
  });
  protected readonly hasRating = computed(() =>
    this.iep().goalsAndObjectives?.some((g) =>
      g.objectives.some(
        (o) => o.measurementType === 'Rating' && (o.baseline !== null || o.target !== null),
      ),
    ),
  );
  /** Something is confirmed, and none of it has anything to read. */
  protected readonly isEmpty = computed(() => {
    const i = this.iep();
    const lists = [
      i.presentLevel,
      i.goalsAndObjectives,
      i.progress?.goals,
      i.services,
      i.supportServices,
      i.accommodations,
      i.behaviourPlan,
    ];
    const others = [
      i.familyPriorities,
      i.studentViews,
      i.placement,
      i.transitionPlan,
      i.familyRole,
      i.medicalInformation,
    ];
    return !lists.some((list) => list?.length) && !others.some((part) => part);
  });

  protected nameOf(who: GuardianProvider): string {
    return personName(this.language.code(), who.fullName, who.fullNameEn);
  }

  /** "2 sessions a week, 45 minutes a session, one to one." */
  protected sessionsOf({ sessionsPerWeek, sessionMinutes, mode }: GuardianService): string {
    this.translations();
    const lang = this.language.code();
    return this.sentence(`services.${mode}`, {
      sessions: sessionsText(sessionsPerWeek, lang, (key, params) =>
        this.transloco.translate(key, params),
      ),
      minutes: unitText(sessionMinutes, 'minute', lang),
    });
  }

  /** Only when they are not those of the IEP, which stand above. */
  protected daysOf({ startDate, endDate }: { startDate: string; endDate: string }): string | null {
    const iep = this.iep();
    if (startDate === iep.startDate && endDate === iep.endDate) return null;
    return this.sentence('services.days', {
      start: this.dateText(startDate),
      end: this.dateText(endDate),
    });
  }

  protected subjectsOf({ forAllSubjects, subjects }: GuardianAccommodation): string {
    return forAllSubjects
      ? this.sentence('accommodations.allSubjects')
      : this.t('accommodations.subjects', { subjects: this.namesOf(subjects) });
  }

  protected namesOf(texts: GuardianAccommodation['subjects']): string {
    const lang = this.language.code();
    return listNames(
      texts.map((text) => localText(lang, text)),
      lang,
    );
  }

  protected sentence(key: string, values: Record<string, string> = {}): string {
    return this.t(
      key,
      Object.fromEntries(Object.entries(values).map(([name, value]) => [name, isolated(value)])),
    );
  }

  private t(key: string, params: Record<string, string>): string {
    this.translations();
    return this.transloco.translate(`iep.myIep.${key}`, params);
  }
}
