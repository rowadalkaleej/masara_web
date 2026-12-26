import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag, translationChanges } from '@shared';
import { IepObjective } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe, IepTextPipe } from './iep-ui';
import { MeasureText } from './measure-text';
import { PointView } from './point-view';
import { masteryRuleText } from './setting-text';

/** An objective of an IEP: its wording, where the student starts and has to get to, who works on it, and what it covers. */
@Component({
  selector: 'app-objective-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    IepPersonPipe,
    IepTextPipe,
    MeasureText,
    PointView,
    Tag,
  ],
  template: `
    @let o = objective();
    <h4>{{ o.performance | iepText }}</h4>
    <dl class="fields">
      @if (o.condition | iepText; as condition) {
        <dt>{{ 'iep.objectives.condition' | transloco }}</dt>
        <dd>{{ condition }}</dd>
      }
      @if (o.criterion | iepText; as criterion) {
        <dt>{{ 'iep.objectives.criterion' | transloco }}</dt>
        <dd>{{ criterion }}</dd>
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
        }
      </dd>
      <dt>{{ 'iep.objectives.target' | transloco }}</dt>
      <dd>
        <app-measure-text [value]="o.target" [type]="o.measurementType" [unit]="o.unit" />
        @if (o.direction) {
          · {{ 'iep.directions.' + o.direction | transloco }}
        }
      </dd>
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
          @if (!team().has(who.id)) {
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
      <dt>{{ 'iep.objectives.covers' | transloco }}</dt>
      <dd class="points">
        @for (p of o.points; track p.id) {
          <app-point-view [point]="p" />
        }
      </dd>
    </dl>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
        padding-block: 12px;
      }
      :host + :host {
        border-block-start: 1px solid var(--color-border);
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

  readonly objective = input.required<IepObjective>();
  /** The ids of the care team members. Who left keeps the objective until it is given to somebody else. */
  readonly team = input.required<ReadonlySet<string>>();

  protected readonly rule = computed(() => {
    this.translations();
    return masteryRuleText(this.objective().masteryRule, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  });
}
