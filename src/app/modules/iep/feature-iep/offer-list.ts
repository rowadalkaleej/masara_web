import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LocalNamePipe, Tag, translationChanges } from '@shared';
import { IepPoint, MasteryRule, OfferedObjective } from '../data-access/models';
import { IEP_STYLES, IepNamesPipe, IepTextPipe } from '../ui/iep-ui';
import { MeasureText } from '../ui/measure-text';
import { masteryRuleText } from '../ui/setting-text';

/** How many are drawn at first, and how many more on demand. */
const STEP = 20;

export interface PickedOffer {
  objectiveId: string;
  pointIds: string[];
}

/** Objectives of the catalog that can be put on the IEP, each with why it is offered. A long list is drawn in steps. */
@Component({
  selector: 'app-offer-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepNamesPipe,
    IepTextPipe,
    LocalNamePipe,
    MatButton,
    MatCheckbox,
    MeasureText,
    Tag,
  ],
  template: `
    <ul>
      @for (o of drawn(); track o.id) {
        @let linked = linkedPoints(o);
        <li class="offered">
          <h3 dir="auto">{{ o.performance | iepText }}</h3>
          <div class="marks">
            @for (r of o.ageRanges; track r.id) {
              <app-tag tone="primary">{{ r | localName }}</app-tag>
            } @empty {
              <app-tag>{{ 'iep.offer.allAges' | transloco }}</app-tag>
            }
          </div>
          <dl class="fields">
            <dt>{{ 'iep.objectives.condition' | transloco }}</dt>
            <dd>{{ o.condition | iepText }}</dd>
            <dt>{{ 'iep.objectives.criterion' | transloco }}</dt>
            <dd>{{ o.criterion | iepText }}</dd>
            <dt>{{ 'iep.offer.goal' | transloco }}</dt>
            <dd>
              {{ o.domain | localName }}
              @if (o.subject) {
                · {{ o.subject | localName }}
              }
            </dd>
            <dt>{{ 'iep.objectives.target' | transloco }}</dt>
            <dd>
              {{ 'iep.measurementTypes.' + o.measurementType | transloco }}
              @if (o.target !== null) {
                · <app-measure-text [value]="o.target" [type]="o.measurementType" />
              }
            </dd>
            @if (o.masteryRule; as rule) {
              <dt>{{ 'iep.settings.masteryRule' | transloco }}</dt>
              <dd>{{ ruleText(rule) }}</dd>
            }
            @if (o.suggestedStrategy; as strategy) {
              <dt>{{ 'iep.objectives.strategy' | transloco }}</dt>
              <dd>{{ strategy | localName }}</dd>
            }
            <dt>{{ 'iep.objectives.sourceDiagnoses' | transloco }}</dt>
            <dd>
              @if (o.sourceDiagnoses.length) {
                {{ o.sourceDiagnoses | iepNames }}
              } @else {
                {{ 'iep.offer.noDiagnosis' | transloco }}
              }
            </dd>
          </dl>
          @if (o.objectiveId) {
            <p class="muted">{{ 'iep.offer.onTheIep' | transloco }}</p>
          } @else {
            @if (linked.length) {
              <fieldset>
                <legend>{{ 'iep.offer.forPoints' | transloco }}</legend>
                @for (p of linked; track p.id) {
                  <div>
                    <mat-checkbox
                      [checked]="isTicked(o.id, p.id)"
                      (change)="tick(o.id, p.id, $event.checked)"
                      >{{ p | localName }}</mat-checkbox
                    >
                  </div>
                }
              </fieldset>
            }
            <button
              matButton="outlined"
              type="button"
              [disabled]="busy() || !isReady(o)"
              (click)="pick(o)"
            >
              {{ 'iep.offer.pick' | transloco }}
              <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
            </button>
            @if (!isReady(o)) {
              <span class="muted">{{ 'iep.offer.choosePoints' | transloco }}</span>
            }
          }
        </li>
      }
    </ul>
    @if (left(); as n) {
      <button matButton type="button" (click)="more()">
        {{ 'iep.offer.more' | transloco: { n } }}
      </button>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .offered {
        padding-block: 16px;
        border-block-end: 1px solid var(--color-border);
        overflow-wrap: anywhere;
      }
      .marks {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-end: 8px;
      }
      .fields {
        margin-block-end: 12px;
      }
      fieldset {
        margin: 0 0 8px;
        padding: 0;
        border: 0;
        min-inline-size: 0;
      }
      legend {
        padding: 0;
        font-weight: 500;
      }
      p {
        margin: 0;
      }
      button + .muted {
        margin-inline-start: 8px;
      }
    `,
  ],
})
export class OfferList {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly objectives = input.required<readonly OfferedObjective[]>();
  /** The points the offer was opened for. With none, each objective asks for its own. */
  readonly points = input.required<readonly IepPoint[]>();
  /** The points of the IEP that can get an objective. */
  readonly free = input.required<readonly IepPoint[]>();
  readonly busy = input.required<boolean>();
  readonly picked = output<PickedOffer>();

  /** Another search starts from the top again. */
  private readonly size = linkedSignal({ source: this.objectives, computation: () => STEP });
  protected readonly drawn = computed(() => this.objectives().slice(0, this.size()));
  protected readonly left = computed(() => this.objectives().length - this.drawn().length);
  /** The chosen points, by the id of the objective. */
  private readonly ticked = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map());

  protected more(): void {
    this.size.update((n) => n + STEP);
  }

  protected linkedPoints(o: OfferedObjective): IepPoint[] {
    return this.points().length ? [] : this.free().filter((p) => o.pointIds.includes(p.id));
  }

  protected isTicked(objective: string, point: string): boolean {
    return !!this.ticked().get(objective)?.has(point);
  }

  protected tick(objective: string, point: string, checked: boolean): void {
    this.ticked.update((ticked) => {
      const points = new Set(ticked.get(objective));
      if (checked) points.add(point);
      else points.delete(point);
      return new Map(ticked).set(objective, points);
    });
  }

  /** One that is linked to points that wait has to be for one of them. */
  protected isReady(o: OfferedObjective): boolean {
    return !this.linkedPoints(o).length || !!this.pointsFor(o).length;
  }

  protected pick(o: OfferedObjective): void {
    this.picked.emit({ objectiveId: o.id, pointIds: this.pointsFor(o) });
  }

  protected ruleText(rule: MasteryRule): string {
    this.translations();
    return masteryRuleText(rule, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }

  private pointsFor(o: OfferedObjective): string[] {
    const points = this.points().length
      ? this.points()
      : this.linkedPoints(o).filter((p) => this.isTicked(o.id, p.id));
    return points.map((p) => p.id);
  }
}
