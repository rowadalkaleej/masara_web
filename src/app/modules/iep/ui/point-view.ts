import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepPoint } from '../data-access/models';
import { IepPersonPipe } from './iep-ui';
import { MeasureText } from './measure-text';

/** A weak point or a strength of the diagnosis, with its answer, its priority, and who assessed it. */
@Component({
  selector: 'app-point-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, LocalNamePipe, IepPersonPipe, MeasureText, Tag],
  template: `
    @let p = point();
    <div class="line">
      <span>{{ p | localName }}</span>
      <app-tag [tone]="p.isStrength ? 'success' : 'warning'">{{
        (p.isStrength ? 'iep.points.strength' : 'iep.points.weakPoint') | transloco
      }}</app-tag>
      @if (waitsFor(); as wait) {
        <app-tag [tone]="wait === 'Pick' ? 'primary' : 'danger'">{{
          'iep.points.waitsFor.' + wait | transloco
        }}</app-tag>
      }
    </div>
    <div class="muted line">
      <span>
        {{ 'iep.points.answer' | transloco }}:
        @if (p.isYes !== null) {
          {{ (p.isYes ? 'definitions.yes' : 'definitions.no') | transloco }}
        } @else {
          <app-measure-text [value]="p.rating ?? p.value" [type]="p.type" [unit]="p.unit" />
        }
      </span>
      @if (p.priority !== null) {
        <span>
          {{ 'iep.priority' | transloco }}: <bdi>{{ p.priority }}</bdi>
        </span>
      }
      <span>
        {{ 'iep.points.assessedBy' | transloco }}: {{ p.author | iepPerson }}
        @if (p.scoredOn) {
          · <bdi>{{ p.scoredOn | appDate }}</bdi>
        }
      </span>
    </div>
  `,
  styles: `
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      overflow-wrap: anywhere;
    }
    .muted {
      font-size: 13px;
    }
  `,
})
export class PointView {
  private readonly store = inject(IepStore);

  readonly point = input.required<IepPoint>();
  /** Nothing is picked or written any more once the IEP ended. */
  protected readonly waitsFor = computed(() =>
    this.store.iep()?.ended ? null : this.point().waitsFor,
  );
}
