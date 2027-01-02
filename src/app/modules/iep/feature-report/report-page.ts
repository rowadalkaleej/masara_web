import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { AuthService, LanguageService, SpecialEducationScopeService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  BarAction,
  ConfirmService,
  GuardianNamePipe,
  HasUnsavedChanges,
  LoadFailed,
  PageHeader,
  Tag,
  TitleActions,
  StudentAbovePipe,
  Skeleton,
  TextLangDirective,
  Sentence,
} from '@shared';
import { GuardianProvider } from '../data-access/guardian-models';
import { IepText } from '../data-access/models';
import {
  OpenReportAbout,
  ProgressReport,
  ReportSkill,
  waitsForVersion,
} from '../data-access/report-models';
import { ReportStore } from '../data-access/report.store';
import { ReportsApi } from '../data-access/reports.api';
import { PartDialog } from '../feature-iep/iep-dialog';
import {
  IEP_STYLES,
  IepPersonPipe,
  IepStudentLinePipe,
  IepStudentNamePipe,
  IepTextPipe,
  studentName,
} from '../ui/iep-ui';
import { REPORT_TONES } from '../ui/report-tones';
import { SkillSteps } from '../ui/skill-steps';
import { IepTermPipe, discardCodeKey } from '../ui/report-title';
import { NotSavedTexts } from './not-saved-texts';
import { ReopenedNote } from './reopened-note';
import { ReportDecisions } from './report-decisions';
import { ReportInformationCard } from './report-information';
import { ReportReader } from './report-reader';
import { ReasonedAct, ReportReasonDialog } from './report-reason-dialog';
import { ReportText } from './report-text';
import { ReportVersions } from './report-versions';

/**
 * The skill of the letter that is the objective at this place. Both lists have the order of the IEP, so in lists of one length it is at the
 * same place. Otherwise only its name tells, when no other one has it. Undefined when nobody can say.
 */
function skillOf({ objectives, content }: ProgressReport, place: number): ReportSkill | undefined {
  const skills = content.skills ?? [];
  const { ar, en } = objectives[place].performance;
  const isIt = (name: IepText) => name.ar === ar && name.en === en;
  const there = skills[place];
  if (skills.length === objectives.length) return isIt(there.name) ? there : undefined;
  const found = skills.filter(({ name }) => isIt(name));
  const isAlone = objectives.filter(({ performance }) => isIt(performance)).length === 1;
  return found.length === 1 && isAlone ? found[0] : undefined;
}

/**
 * A progress report for the staff: what waits for a Supervisor first, then what there is to know, and then the report. While it is a
 * Draft, the Supervisors write to the guardians and decide whether it goes out, and who is responsible for an objective writes an
 * internal note. `?view=guardian` shows the letter as the guardians read it.
 */
@Component({
  selector: 'app-report-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    GuardianNamePipe,
    IepPersonPipe,
    IepStudentLinePipe,
    IepTextPipe,
    LoadFailed,
    MatButton,
    NotSavedTexts,
    PageHeader,
    StudentAbovePipe,
    IepStudentNamePipe,
    IepTermPipe,
    ReopenedNote,
    ReportDecisions,
    ReportInformationCard,
    ReportReader,
    ReportText,
    ReportVersions,
    RouterLink,
    SkillSteps,
    Tag,
    TitleActions,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  providers: [ReportStore],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <!-- One title, also while the report loads: a second one would be read again. -->
    @let report = store.report();
    <app-page-header
      [title]="'iep.report.title' | transloco"
      [subtitle]="report ? (report.student | iepStudentLine) : ''"
      [above]="
        report
          ? (report.student.id
            | studentAbove
              : (report.student | iepStudentName)
              : [
                  { labelKey: 'iep.list.title', link: ['/iep/students', report.student.id] },
                  { labelKey: 'iep.title', link: ['/iep/ieps', report.iepId] },
                ])
          : []
      "
    >
      <app-title-actions actions [inBar]="actions()" />
    </app-page-header>
    @if (report; as r) {
      @if (store.error() ?? error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <app-not-saved-texts />
      <div role="status">
        @if (store.numbersChanged()) {
          <div class="alert alert-info">{{ 'iep.report.numbersChanged' | transloco }}</div>
        }
      </div>
      @if (r.canEdit && !r.isShownToGuardians) {
        <div id="report-not-shown" class="alert alert-info not-shown">
          {{ 'iep.report.notShown' | transloco }}
        </div>
      }
      @if (!isPreview()) {
        @if (about().iepReopenedOn; as on) {
          <app-reopened-note
            class="note"
            [on]="on"
            [newOneComes]="r.newFinalReportComes"
            [reason]="r.iepReopeningReason"
          />
        }
        @if (r.dataChanged && !waitsForVersion(r)) {
          <div class="alert alert-info data-changed">
            <div>
              <strong>{{ 'iep.report.dataChanged.title' | transloco }}</strong>
              <p>{{ 'iep.report.dataChanged.message' | transloco }}</p>
            </div>
          </div>
        }
      }

      @if (isPreview()) {
        <p class="preview">
          {{ 'iep.report.preview.' + r.status | transloco }}
          @if (hasUnsavedText()) {
            {{ 'iep.report.preview.unsaved' | transloco }}
          }
        </p>
        <app-report-reader
          [content]="r.content"
          [about]="about()"
          [supervisor]="supervisor()"
          [skill]="skill()"
        />
      }
      <!-- What is typed stays while the letter is shown. -->
      <div [hidden]="isPreview()">
        <p class="standing">
          <app-tag [tone]="tones[r.status]">{{
            'iep.report.statuses.' + r.status | transloco
          }}</app-tag>
          <span>
            <bdi>{{ r.content.firstDay | appDate }}</bdi> –
            <bdi>{{ r.content.lastDay | appDate }}</bdi>
          </span>
        </p>
        <app-report-decisions [report]="r" (updated)="makeNewVersion()" />
        @if (r.information; as information) {
          <app-report-information [information]="information" [iepId]="r.iepId" />
        }

        <section class="card">
          <h2 class="card-title">{{ 'iep.report.message.title' | transloco }}</h2>
          <app-report-text kind="message" [text]="r.content.message" [canEdit]="r.canEdit" />
        </section>

        <section class="card objectives">
          <h2 class="card-title">{{ 'iep.report.objectives' | transloco }}</h2>
          @for (o of objectives(); track o.item.objectiveId) {
            @let name = o.item.performance | iepText;
            <div class="objective">
              <h3>
                <bdi>{{ name }}</bdi>
              </h3>
              @if (o.progress; as progress) {
                <app-skill-steps [progress]="progress" />
              } @else {
                <p class="muted">{{ 'iep.objectives.statuses.' + o.item.status | transloco }}</p>
              }
              <app-report-text
                kind="comment"
                [objectiveId]="o.item.objectiveId"
                [about]="name"
                [text]="o.item.comment"
                [canEdit]="r.canEdit"
              />
              <app-report-text
                kind="note"
                [objectiveId]="o.item.objectiveId"
                [about]="name"
                [text]="o.item.note?.text ?? null"
                [by]="o.item.note"
                [canEdit]="o.item.canNote"
              />
            </div>
          } @empty {
            <p class="muted">{{ 'iep.report.noObjectives' | transloco }}</p>
          }
        </section>

        @if (r.discussionId; as id) {
          <section class="card discussion">
            <h2 class="card-title">{{ 'iep.report.discussion.title' | transloco }}</h2>
            <a matButton="outlined" [routerLink]="['/conversations', id]">{{
              'iep.report.discussion.open' | transloco
            }}</a>
          </section>
        } @else if (r.status === 'Published' && isSupervisor()) {
          <section class="card discussion">
            <h2 class="card-title">{{ 'iep.report.discussion.title' | transloco }}</h2>
            <p class="muted">{{ 'iep.report.discussion.none' | transloco }}</p>
            <a
              matButton="outlined"
              routerLink="/conversations/report-discussion"
              [queryParams]="{ reportId: r.id }"
              >{{ 'iep.report.discussion.write' | transloco }}</a
            >
          </section>
        }

        <section class="card facts">
          <h2 class="card-title">{{ 'iep.report.facts' | transloco }}</h2>
          <dl class="fields">
            <dt>{{ 'iep.report.status' | transloco }}</dt>
            <dd>
              <app-tag [tone]="tones[r.status]">{{
                'iep.report.statuses.' + r.status | transloco
              }}</app-tag>
              @if (r.status === 'Draft') {
                <p class="muted">
                  {{
                    (r.followsId ? 'iep.report.draftHintUpdate' : 'iep.report.draftHint')
                      | transloco
                  }}
                </p>
              }
            </dd>
            @if (r.kind !== 'OnDemand') {
              <dt>{{ 'iep.report.kind' | transloco }}</dt>
              <dd>
                {{ 'iep.report.kinds.' + r.kind | transloco }}
                @if (r.term; as term) {
                  · <app-sentence [names]="term | iepTerm" />
                }
              </dd>
            }
            <dt>{{ 'iep.report.period' | transloco }}</dt>
            <dd>
              <bdi>{{ r.content.firstDay | appDate }}</bdi> –
              <bdi>{{ r.content.lastDay | appDate }}</bdi>
            </dd>
            <dt>{{ 'iep.report.createdBy' | transloco }}</dt>
            <dd>
              <bdi>{{
                r.created.by
                  ? (r.created.by | iepPerson)
                  : ('iep.report.preparedBySystem' | transloco)
              }}</bdi>
              ·
              <bdi>{{ r.created.at | appDate }}</bdi>
            </dd>
            @if (r.reportRequestId; as id) {
              <dt>{{ 'iep.report.request.label' | transloco }}</dt>
              <dd class="request">
                <a [routerLink]="['/conversations', id]">{{
                  'iep.report.request.open' | transloco
                }}</a>
              </dd>
            }
            @if (r.published; as p) {
              <dt>{{ 'iep.report.publishedBy' | transloco }}</dt>
              <dd>
                <bdi>{{ p.by | iepPerson }}</bdi> · <bdi>{{ p.at | appDate }}</bdi>
              </dd>
              <dt>{{ 'iep.report.openedBy' | transloco }}</dt>
              <dd class="openings">
                @for (o of r.openings; track $index) {
                  <div>
                    <bdi>{{ o.guardian | guardianName }}</bdi> ·
                    <bdi>{{ o.openedAt | appDate: 'datetime' }}</bdi>
                  </div>
                } @empty {
                  {{ 'iep.report.notOpened' | transloco }}
                }
              </dd>
            }
            @if (r.discarded; as d) {
              <dt>{{ 'iep.report.discardedBy' | transloco }}</dt>
              <dd>
                <bdi>{{ d.by ? (d.by | iepPerson) : ('iep.history.bySystem' | transloco) }}</bdi> ·
                <bdi>{{ d.at | appDate }}</bdi>
              </dd>
              <dt>{{ 'iep.actions.reason' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ d.reason ?? (discardCodeKey(d.code) | transloco) }}</bdi>
              </dd>
            }
            @if (r.withdrawn; as w) {
              <dt>{{ 'iep.report.withdrawnBy' | transloco }}</dt>
              <dd>
                <bdi>{{ w.by | iepPerson }}</bdi> · <bdi>{{ w.at | appDate }}</bdi>
              </dd>
              <dt>{{ 'iep.actions.reason' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ w.reason }}</bdi>
              </dd>
            }
          </dl>
          @if (r.versions.length > 1) {
            <app-report-versions [versions]="r.versions" [shownId]="r.id" />
          }
          <a class="to-iep" [routerLink]="['/iep/ieps', r.iepId]">{{
            'iep.report.toIep' | transloco
          }}</a>
        </section>
      </div>
    } @else {
      <app-not-saved-texts />
      @if (store.loading()) {
        <app-skeleton kind="form" />
      } @else if (store.error() === 'errors.unavailable') {
        <app-load-failed (retry)="store.retry()" />
      } @else if (store.error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
    }
  `,
  styles: [
    IEP_STYLES,
    `
      .card + .card {
        margin-block-start: 16px;
      }
      p {
        margin: 0;
      }
      .standing {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
        margin-block-end: 16px;
      }
      app-report-decisions,
      app-report-information {
        margin-block-end: 16px;
      }
      app-report-decisions:empty,
      app-report-information:empty {
        display: none;
      }
      .to-iep,
      app-report-versions {
        display: block;
        margin-block-start: 12px;
      }
      .note {
        margin-block-end: 16px;
      }
      .data-changed p {
        font-weight: 400;
      }
      dd .muted {
        margin-block-start: 4px;
      }
      .preview {
        max-inline-size: 48rem;
        margin: 0 auto 16px;
      }
      .objective {
        display: grid;
        gap: 8px;
        padding-block: 16px;
      }
      .objective + .objective {
        border-block-start: 1px solid var(--color-border);
      }
      h3 {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .discussion .muted {
        margin-block-end: 12px;
      }
    `,
  ],
})
export class ReportPage implements HasUnsavedChanges {
  private readonly api = inject(ReportsApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly scope = inject(SpecialEducationScopeService);
  protected readonly store = inject(ReportStore);

  readonly id = input.required<string>();
  /** `?view=guardian` */
  readonly view = input<string>();
  /** `?skill=`: the one that is open in the letter. */
  readonly skill = input<string>();

  private readonly texts = viewChildren(ReportText);
  /** Asks for the reason of a discard or a withdrawal. */
  private readonly reasoning = new PartDialog<ReportReasonDialog, ReasonedAct>(ReportReasonDialog, {
    width: '32rem',
    maxWidth: 'calc(100vw - 32px)',
  });
  protected readonly tones = REPORT_TONES;
  protected readonly discardCodeKey = discardCodeKey;
  protected readonly waitsForVersion = waitsForVersion;
  /** Why it was not published. */
  protected readonly error = signal<string | null>(null);
  protected readonly isPreview = computed(() => this.view() === 'guardian');
  /** Only they open a discussion. The answer of the API does not say who may. */
  protected readonly isSupervisor = this.scope.isSupervisor;

  protected readonly actions = computed<BarAction[]>(() => {
    const r = this.store.report();
    if (!r) return [];
    const isPreview = this.isPreview();
    const isBusy = this.store.busy();
    const guardianView: BarAction = {
      key: 'guardian-view',
      labelKey: isPreview ? 'iep.report.preview.close' : 'iep.report.preview.open',
      link: [],
      queryParams: isPreview ? {} : { view: 'guardian' },
    };
    if (isPreview) return [guardianView];
    const all: (BarAction | false)[] = [
      guardianView,
      r.canEdit && {
        key: 'discard',
        labelKey: 'iep.report.discard.open',
        waits: isBusy,
        run: () => this.reasoning.open('discard'),
      },
      r.canEdit && {
        key: 'publish',
        labelKey: 'iep.report.publish.open',
        isMain: true,
        notNow: !r.isShownToGuardians && '#report-not-shown',
        waits: isBusy,
        run: () => void this.publish(),
      },
      r.canWithdraw && {
        key: 'withdraw',
        labelKey: 'iep.report.withdraw.open',
        waits: isBusy,
        run: () => this.reasoning.open('withdraw'),
      },
      // With changed data it stands among the decisions.
      r.canMakeNewVersion &&
        !r.dataChanged && {
          key: 'new-version',
          labelKey: 'iep.report.newVersion.open',
          waits: isBusy,
          run: () => this.makeNewVersion(),
        },
    ];
    return all.filter((action) => action !== false);
  });

  /** The objectives, each with how far it is when the guardians are shown that. */
  protected readonly objectives = computed(() => {
    const report = this.store.report();
    return (report?.objectives ?? []).map((item, i) => ({
      item,
      progress: skillOf(report!, i)?.progress,
    }));
  });

  /** What the letter says beside its content. A replaced or a withdrawn one no longer waits for a new report. */
  protected readonly about = computed((): OpenReportAbout => {
    const { kind, term, iepReopenedOn, newFinalReportComes, status, versionNumber, published } =
      this.store.report()!;
    return {
      kind,
      term,
      newFinalReportComes,
      iepReopenedOn: status === 'Published' ? iepReopenedOn : null,
      updatedOn: versionNumber > 1 ? (published?.at ?? null) : null,
    };
  });

  /** The name under the letter: who published it, or who would do so now. */
  protected readonly supervisor = computed((): GuardianProvider | null => {
    const report = this.store.report();
    if (report?.published) return report.published.by;
    const me = this.auth.user();
    return report?.canEdit && me
      ? { fullName: me.fullName, fullNameEn: me.fullNameEn ?? null }
      : null;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.error.set(null);
        this.store.open(id);
      });
    });
    this.store.typed = () => this.texts().flatMap((text) => text.unsaved() ?? []);
    // Without an answer nobody is offered to write.
    this.scope.ensure().catch(() => undefined);
  }

  hasUnsavedChanges(): boolean {
    return (
      this.hasUnsavedText() ||
      this.store.notSaved().length > 0 ||
      this.reasoning.hasUnsavedChanges()
    );
  }

  protected hasUnsavedText(): boolean {
    return this.texts().some((text) => text.hasUnsavedChanges());
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected makeNewVersion(): void {
    this.error.set(null);
    this.store.makeNewVersion((id) => void this.router.navigate(['/iep/reports', id]));
  }

  private async publish(): Promise<void> {
    const report = this.store.report();
    if (!report) return;
    this.error.set(null);
    if (this.hasUnsavedText()) {
      this.error.set('iep.report.publish.unsaved');
      return;
    }
    if (!report.content.message) {
      this.error.set('iep.errors.reports.comment_needed');
      this.texts()
        .find((text) => text.kind() === 'message')
        ?.focus();
      return;
    }
    const isSure = await this.confirm.ask({
      titleKey: 'iep.report.publish.title',
      messageKey: report.followsId
        ? 'iep.report.publish.messageUpdate'
        : 'iep.report.publish.message',
      params: { name: studentName(report.student, this.language.code()) },
      acceptKey: 'iep.report.publish.open',
    });
    if (!isSure) return;
    // What the Supervisor read is what goes out.
    this.store.save((now) => this.api.publish(now, report.fingerprint), {
      refused: (key) => this.error.set(key),
      stillShown: (now) => now.canEdit,
      saidKey: 'iep.report.publish.done',
    });
  }
}
