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
import { AppDatePipe, LocalNamePipe, Tag, TagTone, translationChanges } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepObjective, ObjectiveStatus, OwnTextState } from '../data-access/models';
import { IEP_STYLES, IepNamesPipe, IepPersonPipe, IepTextPipe, leadTo } from './iep-ui';
import { MeasureText } from './measure-text';
import { PointView } from './point-view';
import { masteryRuleText } from './setting-text';

const STATUS_TONES: Record<ObjectiveStatus, TagTone> = {
  NotStarted: 'neutral',
  Mastered: 'success',
  Stopped: 'neutral',
};
const OWN_TEXT_TONES: Record<OwnTextState, TagTone> = {
  Waiting: 'gold',
  Rejected: 'danger',
  Approved: 'success',
};

/** An objective of an IEP: its wording, where it stands, where the student starts and has to get to, who works on it, and what it covers. */
@Component({
  selector: 'app-objective-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    IepNamesPipe,
    IepPersonPipe,
    IepTextPipe,
    MeasureText,
    PointView,
    Tag,
  ],
  template: `
    @let o = objective();
    <h4 #heading tabindex="-1" dir="auto" [id]="fragment()">{{ o.performance | iepText }}</h4>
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
    @if (o.stop || o.ownText) {
      <dl class="fields">
        @if (o.stop; as stop) {
          <dt>{{ 'iep.objectives.stopReason' | transloco }}</dt>
          <dd>
            <p class="text">
              <bdi>{{ stop.reason }}</bdi>
            </p>
            <span class="muted"
              >{{ stop.by | iepPerson }} · <bdi>{{ stop.at | appDate }}</bdi></span
            >
          </dd>
        }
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
                >{{ own.decidedBy | iepPerson }} · <bdi>{{ own.decidedAt | appDate }}</bdi></span
              >
            </dd>
          }
          <dt>{{ 'iep.ownText.writtenBy' | transloco }}</dt>
          <dd>
            {{ own.author | iepPerson }} · <bdi>{{ own.sentAt | appDate }}</bdi>
          </dd>
        }
      </dl>
    }
    @if (!brief()) {
      <dl class="fields">
        @if (o.condition | iepText; as condition) {
          <dt>{{ 'iep.objectives.condition' | transloco }}</dt>
          <dd>
            <bdi>{{ condition }}</bdi>
          </dd>
        }
        @if (o.criterion | iepText; as criterion) {
          <dt>{{ 'iep.objectives.criterion' | transloco }}</dt>
          <dd>
            <bdi>{{ criterion }}</bdi>
          </dd>
        }
        <dt>{{ 'iep.objectives.baseline' | transloco }}</dt>
        <dd>
          @if (o.baseline === null) {
            {{ 'iep.objectives.noBaseline' | transloco }}
          } @else {
            <app-measure-text [value]="o.baseline" [type]="o.measurementType" [unit]="o.unit" />
            @if (o.baselineOn) {
              · <bdi>{{ o.baselineOn | appDate }}</bdi>
            }
            @if (o.isBaselineCorrected) {
              <app-tag>{{ 'iep.objectives.baselineCorrected' | transloco }}</app-tag>
            }
          }
        </dd>
        <dt>{{ 'iep.objectives.target' | transloco }}</dt>
        <dd>
          <app-measure-text [value]="o.target" [type]="o.measurementType" [unit]="o.unit" />
          @if (o.direction) {
            · {{ 'iep.directions.' + o.direction | transloco }}
          }
        </dd>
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
            {{ who | iepPerson }}
            @if (!store.iep()?.ended && !team().has(who.id)) {
              <app-tag tone="warning">{{ 'iep.objectives.leftTeam' | transloco }}</app-tag>
            }
          } @else {
            {{ 'iep.objectives.nobody' | transloco }}
          }
        </dd>
        @if (o.suggestedStrategy; as strategy) {
          <dt>{{ 'iep.objectives.strategy' | transloco }}</dt>
          <dd>{{ strategy | localName }}</dd>
        }
        @if (o.suggestedFamilyActivity | iepText; as activity) {
          <dt>{{ 'iep.objectives.familyActivity' | transloco }}</dt>
          <dd>{{ activity }}</dd>
        }
        @if (o.sourceDiagnoses.length) {
          <dt>{{ 'iep.objectives.sourceDiagnoses' | transloco }}</dt>
          <dd>{{ o.sourceDiagnoses | iepNames }}</dd>
        }
        <dt>{{ 'iep.objectives.covers' | transloco }}</dt>
        <dd class="points">
          @for (p of o.points; track p.id) {
            <app-point-view [point]="p" />
          } @empty {
            {{ 'iep.objectives.noPoints' | transloco }}
          }
        </dd>
      </dl>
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
      .fields + .fields {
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
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly store = inject(IepStore);

  readonly objective = input.required<IepObjective>();
  /** The ids of the care team members. Who left keeps the objective until it is given to somebody else. */
  readonly team = input.required<ReadonlySet<string>>();

  /** The wording and where it stands only, above a form with the rest. */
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
