import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe } from '@shared';
import { IepGoal } from '../data-access/models';
import { IEP_STYLES } from '../ui/iep-ui';
import { ObjectiveView } from '../ui/objective-view';
import { PointView } from '../ui/point-view';

/**
 * The goals of the IEP with their objectives: the academic services by subject, or the skill services by domain. A goal has
 * no wording of its own. The points that no objective covers yet stand under their goal.
 */
@Component({
  selector: 'app-goals-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, ObjectiveView, PointView],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'iep.goals.' + kind() + '.title' | transloco }}</h2>
      @for (g of goals(); track g.id) {
        <section class="goal">
          <h3>
            @if (kind() === 'skills') {
              {{ g.domain | localName }}
            } @else if (g.subject) {
              {{ g.subject | localName }}
            } @else {
              {{ 'iep.goals.noSubject' | transloco }}
            }
          </h3>
          @for (o of g.objectives; track o.id) {
            <app-objective-view [objective]="o" [team]="team()" />
          }
          @if (g.pointsWithoutObjective.length) {
            <div class="uncovered">
              <h4>{{ 'iep.goals.withoutObjective' | transloco }}</h4>
              <p class="muted">{{ 'iep.goals.withoutObjectiveHint' | transloco }}</p>
              <ul>
                @for (p of g.pointsWithoutObjective; track p.id) {
                  <li><app-point-view [point]="p" /></li>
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
        font-size: 16px;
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
        margin: 0;
        padding-inline-start: 20px;
      }
    `,
  ],
})
export class GoalsCard {
  readonly kind = input.required<'academic' | 'skills'>();
  readonly goals = input.required<readonly IepGoal[]>();
  /** The ids of the care team members. */
  readonly team = input.required<ReadonlySet<string>>();
}
