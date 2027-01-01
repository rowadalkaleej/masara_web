import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { LanguageService, objectiveFragment } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  LocalNamePipe,
  Tag,
  TagTone,
  translationChanges,
  TextLangDirective,
  Sentence,
} from '@shared';
import {
  IepCareTeamMember,
  IepObjective,
  ObjectiveStatus,
  OwnTextState,
} from '../data-access/models';
import { IepStore } from '../data-access/iep.store';
import { AccessMark } from './access-mark';
import { IEP_STYLES, IepNamesPipe, IepPersonPipe, IepTextPipe, leadTo } from './iep-ui';
import { MasteryView } from './mastery-view';
import { ObjectiveFacts, StopFacts } from './objective-facts';
import { ObjectiveProgressView } from './objective-progress';
import { PointView } from './point-view';
import { masteryRuleText } from './setting-text';

const STATUS_TONES: Record<ObjectiveStatus, TagTone> = {
  NotStarted: 'neutral',
  InProgress: 'information',
  // It waits for a Supervisor.
  RuleMet: 'waiting',
  Mastered: 'success',
  Stopped: 'neutral',
};
const OWN_TEXT_TONES: Record<OwnTextState, TagTone> = {
  Waiting: 'waiting',
  Rejected: 'problem',
  Approved: 'success',
};

/**
 * An objective of an IEP: its wording, where it stands and how far it is, where the student starts and has to get to, who works on it, and what
 * it covers. What is put in it stands under the progress.
 */
@Component({
  selector: 'app-objective-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AccessMark,
    AppDatePipe,
    LocalNamePipe,
    IepNamesPipe,
    IepPersonPipe,
    IepTextPipe,
    MasteryView,
    ObjectiveFacts,
    ObjectiveProgressView,
    PointView,
    StopFacts,
    Tag,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let o = objective();
    <h4 #heading tabindex="-1" [id]="fragment()">
      <bdi>{{ o.performance | iepText }}</bdi>
    </h4>
    @if (o.status || o.ownText) {
      <div class="marks">
        @if (o.status; as status) {
          <app-tag [tone]="statusTones[status]">{{
            'iep.objectives.statuses.' + status | transloco
          }}</app-tag>
        }
        @if (o.ownText; as own) {
          <app-tag [tone]="ownTextTones[own.state]">{{
            'iep.ownText.states.' + own.state | transloco
          }}</app-tag>
        }
      </div>
    }
    @if (o.status === 'RuleMet' && store.asksForWork()) {
      <p>{{ 'iep.progress.ruleMet' | transloco }}</p>
    }
    <app-objective-progress [objective]="o" />
    <ng-content />
    <!-- A printed copy can reach the guardians, who read that it is mastered and no more. -->
    @if (!store.isOnPaper() && o.mastery; as mastery) {
      <app-mastery-view [mastery]="mastery" [objective]="o" />
    }
    @if (o.stop || o.ownText) {
      <app-stop-facts [stop]="o.stop">
        @if (o.ownText; as own) {
          @if (own.rejectCode; as code) {
            <dt>{{ 'iep.ownText.rejectReason' | transloco }}</dt>
            <dd>
              {{ 'iep.rejectCodes.' + code | transloco }} · <bdi>{{ own.decidedAt | appDate }}</bdi>
            </dd>
          } @else if (own.rejectReason) {
            <dt>{{ 'iep.ownText.rejectReason' | transloco }}</dt>
            <dd>
              <p class="text">
                <bdi>{{ own.rejectReason }}</bdi>
              </p>
              <span class="muted"
                ><bdi>{{ own.decidedBy | iepPerson }}</bdi> ·
                <bdi>{{ own.decidedAt | appDate }}</bdi></span
              >
            </dd>
          }
          <dt>{{ 'iep.ownText.writtenBy' | transloco }}</dt>
          <dd>
            <bdi>{{ own.author | iepPerson }}</bdi> · <bdi>{{ own.sentAt | appDate }}</bdi>
          </dd>
        }
      </app-stop-facts>
    }
    @if (!brief()) {
      <app-objective-facts [objective]="o">
        @if (o.measurementType === 'PercentCorrect') {
          <dt>{{ 'iep.objectives.trials' | transloco }}</dt>
          <dd>
            <bdi>{{ o.trials ?? '—' }}</bdi>
          </dd>
          <dt>{{ 'iep.objectives.minimumAttempts' | transloco }}</dt>
          <dd>
            <bdi>{{ o.minimumAttempts ?? '—' }}</bdi>
          </dd>
        }
        <dt>{{ 'iep.settings.masteryRule' | transloco }}</dt>
        <dd>{{ rule() }}</dd>
        <dt>{{ 'iep.priority' | transloco }}</dt>
        <dd>
          <bdi>{{ o.priority ?? '—' }}</bdi>
        </dd>
        <dt>{{ 'iep.objectives.responsible' | transloco }}</dt>
        <dd>
          @if (o.responsible; as who) {
            <bdi>{{ who | iepPerson }}</bdi>&ngsp;<app-access-mark
              [person]="who"
              [members]="members()"
            />
          } @else {
            {{ 'iep.objectives.nobody' | transloco }}
          }
        </dd>
        @if (o.suggestedStrategy; as strategy) {
          <dt>{{ 'iep.objectives.strategy' | transloco }}</dt>
          <dd>
            <bdi>{{ strategy | localName }}</bdi>
          </dd>
        }
        @if (o.suggestedFamilyActivity | iepText; as activity) {
          <dt>{{ 'iep.objectives.familyActivity' | transloco }}</dt>
          <dd>
            <bdi>{{ activity }}</bdi>
          </dd>
        }
        @if (o.sourceDiagnoses.length) {
          <dt>{{ 'iep.objectives.sourceDiagnoses' | transloco }}</dt>
          <dd>
            <app-sentence [names]="o.sourceDiagnoses | iepNames" />
          </dd>
        }
        <dt>{{ 'iep.objectives.covers' | transloco }}</dt>
        <dd class="points">
          @for (p of o.points; track p.id) {
            <app-point-view [point]="p" />
          } @empty {
            {{ 'iep.objectives.noPoints' | transloco }}
          }
        </dd>
      </app-objective-facts>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      .marks {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-end: 8px;
      }
      p {
        margin: 0 0 8px;
      }
      app-objective-progress {
        margin-block-end: 8px;
      }
      app-mastery-view + app-stop-facts,
      app-mastery-view + app-objective-facts,
      app-stop-facts + app-objective-facts {
        margin-block-start: 8px;
      }
      h4 {
        margin: 0 0 8px;
        font-size: 14px;
        overflow-wrap: anywhere;
      }
      .points {
        display: grid;
        gap: 12px;
      }
    `,
  ],
})
export class ObjectiveView {
  protected readonly store = inject(IepStore);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly objective = input.required<IepObjective>();
  /** The care team. */
  readonly members = input.required<readonly IepCareTeamMember[]>();

  /** The wording, where it stands and how far it is only, above a form with the rest. */
  readonly brief = input(false);

  protected readonly statusTones = STATUS_TONES;
  protected readonly ownTextTones = OWN_TEXT_TONES;
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly fragment = computed(() => objectiveFragment(this.objective().id));
  protected readonly rule = computed(() => {
    this.translations();
    return masteryRuleText(this.objective().masteryRule, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  });

  focus(): void {
    this.heading().nativeElement.focus();
  }

  /** Brings it into view on a long page. */
  lead(): void {
    leadTo(this.heading().nativeElement);
  }
}
