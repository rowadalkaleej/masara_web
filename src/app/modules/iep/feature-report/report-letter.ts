import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, translationChanges } from '@shared';
import { GuardianObjectiveStatus, GuardianProvider } from '../data-access/guardian-models';
import { ReportChange, ReportContent, ReportSkill } from '../data-access/report-models';
import { IepTextPipe, isolated, studentName } from '../ui/iep-ui';
import { SkillSteps } from '../ui/skill-steps';
import { SupervisorSays } from './supervisor-says';

/** A skill opens when there is more to read than its name. */
export const opens = ({ status, progress, comment }: ReportSkill): boolean =>
  (status === 'Mastered' || status === 'InProgress') && !!(progress || comment);

/** A progress report as a short letter to the guardians. What they are not shown is simply not there. */
@Component({
  selector: 'app-report-letter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepTextPipe,
    MatIcon,
    RouterLink,
    SkillSteps,
    SupervisorSays,
    TranslocoPipe,
  ],
  template: `
    @let c = content();
    <h2 class="headline">{{ headline() }}</h2>
    <p class="period">
      <bdi>{{ c.firstDay | appDate }}</bdi> – <bdi>{{ c.lastDay | appDate }}</bdi>
    </p>
    @if (c.message; as message) {
      <app-supervisor-says class="message" [text]="message" [supervisor]="supervisor()" />
    }
    @for (part of parts(); track part.key) {
      <section [class]="part.key">
        <h3>{{ 'iep.report.' + part.key + '.' + gender() | transloco }}</h3>
        <ul>
          @for (s of part.skills; track s.index) {
            <li [class.link]="s.opens">
              @if (s.opens) {
                <a
                  [routerLink]="[]"
                  [queryParams]="{ skill: s.index }"
                  queryParamsHandling="merge"
                  [attr.data-skill]="s.index"
                  (click)="opened.emit()"
                >
                  <span class="name">
                    <bdi>{{ s.skill.name | iepText }}</bdi>
                    @if (s.skill.progress; as progress) {
                      <app-skill-steps [progress]="progress" />
                    }
                  </span>
                  <mat-icon svgIcon="chevron_left" class="flip" aria-hidden="true" />
                </a>
              } @else {
                <bdi>{{ s.skill.name | iepText }}</bdi>
              }
            </li>
          }
        </ul>
      </section>
    }
    @if (c.atHome?.length) {
      <section class="atHome">
        <h3>{{ 'iep.report.atHome.' + gender() | transloco }}</h3>
        <ul>
          @for (a of c.atHome; track $index) {
            <li>
              <bdi>{{ a.instruction | iepText }}</bdi>
              <span class="about"
                ><bdi>{{ a.skill | iepText }}</bdi></span
              >
            </li>
          }
        </ul>
      </section>
    }
    @if (moreKey(); as more) {
      <details>
        <summary>{{ more | transloco }}</summary>
        @if (sessions(); as s) {
          <ul class="sessions">
            <li>{{ 'iep.report.sessions.held' | transloco: { n: s.held, total: s.total } }}</li>
            @if (s.notHeld; as n) {
              <li>
                {{ 'iep.report.sessions.notHeld' | transloco: { n } }}
                <ul class="reasons">
                  @for (r of s.reasons; track r.reason) {
                    <li>
                      {{ 'iep.report.sessions.reasons.' + r.reason | transloco: { n: r.count } }}
                    </li>
                  }
                </ul>
              </li>
            }
            @if (s.beingCompleted; as n) {
              <li>{{ 'iep.report.sessions.beingCompleted' | transloco: { n } }}</li>
            }
            @if (s.notRecorded; as n) {
              <li>{{ 'iep.report.sessions.notRecorded' | transloco: { n } }}</li>
            }
          </ul>
        }
        @for (o of others(); track $index) {
          <div class="other">
            <h3>
              <bdi>{{ o.skill.name | iepText }}</bdi>
            </h3>
            <p>
              {{ 'iep.report.others.' + o.skill.status | transloco }}
              @if (o.stop; as stop) {
                (<bdi>{{ stop.date | appDate }}</bdi
                >)
              }
            </p>
            @if (o.stop?.reason; as reason) {
              <p class="reason">
                <bdi>{{ reason }}</bdi>
              </p>
            }
            @if (o.skill.comment; as comment) {
              <app-supervisor-says [text]="comment" [supervisor]="supervisor()" />
            }
          </div>
        }
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 18px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
    .headline {
      margin: 0;
      font-size: 26px;
      line-height: 1.35;
      color: var(--color-primary-ink);
    }
    .period {
      margin-block-start: 4px;
      font-size: 16px;
      color: var(--color-text-secondary);
    }
    .message {
      margin-block-start: 16px;
    }
    h3 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    section {
      margin-block-start: 32px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    section li {
      padding-block: 16px;
      border-block-end: 1px solid var(--color-border);
    }
    section li.link {
      padding-block: 0;
    }
    section a {
      display: flex;
      align-items: center;
      gap: 12px;
      min-block-size: 48px;
      padding-block: 16px;
      color: inherit;
      text-decoration: none;
    }
    section a:hover bdi {
      text-decoration: underline;
    }
    .name {
      flex: 1;
      display: grid;
      gap: 8px;
      min-inline-size: 0;
      font-weight: 500;
    }
    app-skill-steps {
      font-size: 16px;
      font-weight: 400;
    }
    mat-icon {
      flex: none;
      color: var(--color-text-muted);
    }
    :host-context([dir='ltr']) .flip {
      transform: scaleX(-1);
    }
    .about {
      display: block;
      font-size: 16px;
      color: var(--color-text-secondary);
    }
    details {
      margin-block-start: 24px;
    }
    summary {
      padding-block: 12px;
      font-weight: 500;
      color: var(--color-primary);
      cursor: pointer;
    }
    .reasons {
      padding-inline-start: 24px;
      list-style: disc;
    }
    .other {
      display: grid;
      gap: 4px;
      margin-block-start: 16px;
    }
    .other h3 {
      font-size: 18px;
    }
    .reason {
      white-space: pre-wrap;
      color: var(--color-text-secondary);
    }
  `,
})
export class ReportLetter {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly content = input.required<ReportContent>();
  /** Null while nobody knows who will publish it. */
  readonly supervisor = input.required<GuardianProvider | null>();
  /** Somebody taps a skill. The address leads to it. */
  readonly opened = output<void>();

  /** It chooses between words. When nobody knows it, they speak of the child. */
  protected readonly gender = computed(() => this.content().student.gender ?? 'Unknown');

  protected readonly parts = computed(() =>
    [
      { key: 'canDo', skills: this.ofStatus('Mastered') },
      { key: 'workingOn', skills: this.ofStatus('InProgress') },
    ].filter(({ skills }) => skills.length),
  );

  protected readonly sessions = computed(() => {
    const sessions = this.content().sessions;
    return sessions?.total ? sessions : null;
  });

  /** Those that were not started, and those that were stopped, with when and why. */
  protected readonly others = computed(() =>
    [...this.ofStatus('NotStarted'), ...this.ofStatus('Stopped')].map(({ skill }) => ({
      skill,
      stop: skill.changes?.find(
        (c): c is Extract<ReportChange, { reason?: string }> => c.kind === 'Stopped',
      ),
    })),
  );

  /** What is folded away. Null when there is nothing. */
  protected readonly moreKey = computed(() => {
    const [hasSessions, hasSkills] = [!!this.sessions(), !!this.others().length];
    if (!hasSessions && !hasSkills) return null;
    return `iep.report.more.${hasSessions ? (hasSkills ? 'both' : 'sessions') : 'skills'}`;
  });

  /** "Sara mastered two new skills", "Sara is working on 4 skills", or a plain sentence. */
  protected readonly headline = computed(() => {
    this.translations();
    const { headline, student } = this.content();
    const name = isolated(studentName(student, this.language.code()));
    const { masteredInPeriod = 0, workingOn = 0 } = headline ?? {};
    if (!masteredInPeriod && !workingOn) return this.t('headline.plain', { name });
    return masteredInPeriod
      ? this.t(`headline.mastered.${this.gender()}`, {
          name,
          skills: this.skillsText('newSkills', masteredInPeriod),
        })
      : this.t(`headline.workingOn.${this.gender()}`, {
          name,
          skills: this.skillsText('skills', workingOn),
        });
  });

  private ofStatus(status: GuardianObjectiveStatus) {
    return (this.content().skills ?? []).flatMap((skill, index) =>
      skill.status === status ? [{ skill, index, opens: opens(skill) }] : [],
    );
  }

  /** Two is a word in both languages, though English has no form of its own for it. */
  private skillsText(key: string, n: number): string {
    const form = n === 2 ? 'two' : new Intl.PluralRules(this.language.code()).select(n);
    return this.t(`${key}.${form}`, { n });
  }

  private t(key: string, params: Record<string, unknown>): string {
    return this.transloco.translate(`iep.report.${key}`, params);
  }
}
