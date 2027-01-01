import { ChangeDetectionStrategy, Component, inject, input, viewChildren } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LocalNamePipe, SectionTitle, Tag, TextLangDirective } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepCareTeamMember, IepGoal, IepPoint } from '../data-access/models';
import { IEP_STYLES } from '../ui/iep-ui';
import { ProgressAverageText } from '../ui/objective-progress';
import { PointView } from '../ui/point-view';
import { ObjectiveAdder } from './objective-adder';
import { ObjectiveItem } from './objective-item';

/**
 * The goals of the IEP with their objectives: the academic services by subject, or the skill services by domain. A goal has
 * no wording of its own. The points that no objective covers yet stand under their goal. Whoever may add an objective starts
 * from there, for one point or for those that are ticked, and finds the points of a stopped objective there too.
 */
@Component({
  selector: 'app-goals-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    MatButton,
    MatCheckbox,
    ObjectiveItem,
    PointView,
    ProgressAverageText,
    Tag,
    SectionTitle,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <h2 class="card-title" [appSectionTitle]="'iep.goals.' + kind() + '.title' | transloco">
        {{ 'iep.goals.' + kind() + '.title' | transloco }}
      </h2>
      @for (g of goals(); track g.id) {
        <section class="goal">
          <h3>
            @if (kind() === 'skills') {
              <bdi>{{ g.domain | localName }}</bdi>
            } @else if (g.subject) {
              <bdi>{{ g.subject | localName }}</bdi>
            } @else {
              {{ 'iep.goals.noSubject' | transloco }}
            }
          </h3>
          @if (g.progress?.of) {
            <p class="muted">
              <app-progress-average [average]="g.progress" [isMastered]="g.isMastered" />
            </p>
          }
          @for (o of g.objectives; track o.id) {
            <app-objective-item [objective]="o" [members]="members()" />
          }
          @let points = pointsOf(g);
          @if (points.length) {
            <div class="uncovered">
              <h4>{{ 'iep.goals.withoutObjective' | transloco }}</h4>
              @if (!store.iep()?.ended) {
                <p class="muted">{{ 'iep.goals.withoutObjectiveHint' | transloco }}</p>
              }
              <ul>
                @for (p of points; track p.id) {
                  <li>
                    @if (adder.canCombine()) {
                      <mat-checkbox
                        [checked]="adder.isChosen(p.id)"
                        [aria-label]="'iep.offer.choosePoint' | transloco: { name: p | localName }"
                        (change)="adder.choose(p.id, $event.checked)"
                      />
                    }
                    <div class="point">
                      <app-point-view [point]="p" />
                      @if (!p.waitsFor) {
                        <app-tag>{{ 'iep.points.objectiveStopped' | transloco }}</app-tag>
                      }
                      @if (adder.canAdd()) {
                        <div class="actions">
                          <!-- The catalog links none to a point that needs an objective. -->
                          @if (p.waitsFor !== 'Objective') {
                            <button matButton="outlined" type="button" (click)="adder.pick([p])">
                              {{ 'iep.offer.open' | transloco }}
                              <span class="cdk-visually-hidden">{{ p | localName }}</span>
                            </button>
                          }
                          <button matButton="outlined" type="button" (click)="adder.write([p])">
                            {{ 'iep.ownText.write' | transloco }}
                            <span class="cdk-visually-hidden">{{ p | localName }}</span>
                          </button>
                        </div>
                      }
                    </div>
                  </li>
                }
              </ul>
            </div>
          }
        </section>
      } @empty {
        <p class="muted">{{ 'iep.goals.' + kind() + '.empty' | transloco }}</p>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      .goal + .goal {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border-strong);
      }
      h3 {
        color: var(--color-primary-ink);
      }
      h4 {
        margin: 12px 0 4px;
        font-size: 14px;
      }
      p {
        margin: 0 0 8px;
      }
      ul {
        display: grid;
        gap: 12px;
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: flex;
        align-items: flex-start;
        gap: 4px;
      }
      .point {
        display: grid;
        flex: 1;
        justify-items: start;
        gap: 8px;
        min-inline-size: 0;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
    `,
  ],
})
export class GoalsCard implements HasUnsavedChanges {
  protected readonly adder = inject(ObjectiveAdder);
  protected readonly store = inject(IepStore);

  readonly kind = input.required<'academic' | 'skills'>();
  readonly goals = input.required<readonly IepGoal[]>();
  /** The care team. */
  readonly members = input.required<readonly IepCareTeamMember[]>();

  private readonly items = viewChildren(ObjectiveItem);

  hasUnsavedChanges(): boolean {
    return this.items().some((item) => item.hasUnsavedChanges());
  }

  protected pointsOf(goal: IepGoal): readonly IepPoint[] {
    return this.adder.canAdd()
      ? (this.adder.free().get(goal.id) ?? [])
      : goal.pointsWithoutObjective;
  }
}
