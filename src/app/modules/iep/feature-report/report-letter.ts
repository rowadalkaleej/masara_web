import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { translationChanges, TextLangDirective, Sentence } from '@shared';
import { GuardianObjectiveStatus, GuardianProvider } from '../data-access/guardian-models';
import {
  OpenReportAbout,
  ReportContent,
  ReportResult,
  ReportSkill,
} from '../data-access/report-models';
import { shownResult } from '../data-access/session-values';
import { plainMeasure } from '../feature-my-iep/my-status';
import { IepTextPipe } from '../ui/iep-ui';
import { SkillSteps } from '../ui/skill-steps';
import { ReopenedNote } from './reopened-note';
import { reportHeadline } from './report-headline';
import { ReportPeriod } from './report-period';
import { notWorkedOnKey, sessionTexts } from './report-texts';
import { SkillChanges } from './skill-changes';
import { SupervisorSays } from './supervisor-says';

/** A skill opens when there is more to read than its name. */
export const opens = ({ status, progress, comment }: ReportSkill): boolean =>
  (status === 'Mastered' || status === 'InProgress') && !!(progress || comment);

/** A progress report as a short letter to the guardians. What they are not shown is simply not there. */
@Component({
  selector: 'app-report-letter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepTextPipe,
    MatIcon,
    ReopenedNote,
    ReportPeriod,
    RouterLink,
    SkillChanges,
    SkillSteps,
    SupervisorSays,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let c = content();
    @if (about().iepReopenedOn; as on) {
      <app-reopened-note [on]="on" [newOneComes]="about().newFinalReportComes" />
    }
    <h2 class="headline"><app-sentence [text]="headline()" /></h2>
    <app-report-period class="period" [content]="c" [about]="about()" />
    @if (c.message; as message) {
      <app-supervisor-says class="message" [text]="message" [supervisor]="supervisor()" />
    }
    @for (part of parts(); track part.key) {
      <section [class]="part.key">
        <h3>{{ 'iep.report.' + part.title | transloco }}</h3>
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
                    @if (s.fromTo; as text) {
                      <span class="from-to">{{ text }}</span>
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
    @if (carriesOver().length) {
      <section class="carriesOver">
        <h3>{{ 'iep.report.final.carriesOver' | transloco }}</h3>
        <ul>
          @for (s of carriesOver(); track $index) {
            <li>
              <bdi>{{ s.name | iepText }}</bdi>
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
        @if (sessions().length) {
          <ul class="sessions">
            @for (line of sessions(); track $index) {
              <li>
                <app-sentence [text]="line.text" />&ngsp;
                @if (line.reasons.length) {
                  <ul class="reasons">
                    @for (reason of line.reasons; track $index) {
                      <li>{{ reason }}</li>
                    }
                  </ul>
                }
              </li>
            }
          </ul>
        }
        @for (o of others(); track $index) {
          <div class="other">
            <h3>
              <bdi>{{ o.skill.name | iepText }}</bdi>
            </h3>
            @if (o.tellsStatus) {
              <p>{{ o.statusKey | transloco }}</p>
            }
            @if (o.skill.changes?.length) {
              <app-skill-changes [skill]="o.skill" />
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
    app-reopened-note {
      margin-block-end: 16px;
      font-size: 16px;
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
    app-skill-steps,
    .from-to {
      font-size: 16px;
      font-weight: 400;
    }
    .from-to {
      color: var(--color-text-secondary);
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
  `,
})
export class ReportLetter {
  private readonly headlineOf = reportHeadline();
  private readonly inWords = plainMeasure();
  private readonly sessionsOf = sessionTexts();
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly content = input.required<ReportContent>();
  readonly about = input.required<OpenReportAbout>();
  /** Null while nobody knows who will publish it. */
  readonly supervisor = input.required<GuardianProvider | null>();
  /** Somebody taps a skill. The address leads to it. */
  readonly opened = output<void>();

  /** It chooses between words. When nobody knows it, they speak of the child. */
  protected readonly gender = computed(() => this.content().student.gender ?? 'Unknown');

  /** The plan is over, so it is told in the past. */
  protected readonly isFinal = computed(() => this.about().kind === 'Final');

  protected readonly parts = computed(() => {
    this.translations();
    return [
      { key: 'canDo', title: `canDo.${this.gender()}`, skills: this.ofStatus('Mastered') },
      {
        key: 'workingOn',
        title: this.isFinal() ? 'final.workedOn' : `workingOn.${this.gender()}`,
        skills: this.ofStatus('InProgress'),
      },
    ].filter(({ skills }) => skills.length);
  });

  /** What the next IEP took over. Without one, or when it took nothing, nothing is said of it. */
  protected readonly carriesOver = computed(() =>
    (this.content().skills ?? []).filter((skill) => skill.carriesOver),
  );

  protected readonly sessions = computed(() => {
    this.translations();
    return this.sessionsOf(this.content().sessions);
  });

  /** Those that were not started, and those that were stopped. That one was stopped is among its changes, unless they are not shown. */
  protected readonly others = computed(() =>
    (['NotStarted', 'Stopped'] as const).flatMap((status) =>
      this.ofStatus(status).map(({ skill }) => ({
        skill,
        statusKey: notWorkedOnKey(status, this.about().kind),
        tellsStatus: !skill.changes?.some(({ kind }) => kind === 'Stopped'),
      })),
    ),
  );

  /** What is folded away. Null when there is nothing. */
  protected readonly moreKey = computed(() => {
    const [hasSessions, hasSkills] = [!!this.sessions().length, !!this.others().length];
    if (!hasSessions && !hasSkills) return null;
    return `iep.report.more.${hasSessions ? (hasSkills ? 'both' : 'sessions') : 'skills'}`;
  });

  /** "Sara mastered two new skills", "Sara is working on 4 skills", or a plain sentence. */
  protected readonly headline = computed(() => {
    this.translations();
    return this.headlineOf(this.content(), this.about().kind);
  });

  /** Of a Final report: "At the start: 4 out of 10. In the end: 8 out of 10." Null without both. */
  private fromTo({ progress }: ReportSkill): string | null {
    if (!this.isFinal() || !progress?.start || !progress.now) return null;
    const { start, now, measurementType, unit = null } = progress;
    const inWords = ({ value }: ReportResult) =>
      this.inWords(shownResult(value, measurementType), { measurementType, unit });
    return this.transloco.translate('iep.report.final.fromTo', {
      start: inWords(start),
      now: inWords(now),
    });
  }

  private ofStatus(status: GuardianObjectiveStatus) {
    return (this.content().skills ?? []).flatMap((skill, index) =>
      skill.status === status
        ? [{ skill, index, opens: opens(skill), fromTo: this.fromTo(skill) }]
        : [],
    );
  }
}
