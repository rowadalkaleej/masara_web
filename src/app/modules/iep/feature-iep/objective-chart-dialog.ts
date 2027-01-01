import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded, TextLangDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepObjective } from '../data-access/models';
import { IepTextPipe } from '../ui/iep-ui';
import { ObjectiveChart } from '../ui/objective-chart';

export interface ObjectiveChartOf {
  iepId: string;
  objective: Pick<IepObjective, 'id' | 'performance'>;
}

/** The results of one objective over time. They are read when it opens. */
@Component({
  selector: 'app-objective-chart-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepTextPipe,
    LoadFailed,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    ObjectiveChart,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">{{ 'iep.chart.title' | transloco }}</h2>
    <mat-dialog-content>
      <p>
        <bdi>{{ of.objective.performance | iepText }}</bdi>
      </p>
      @if (chart.value(); as c) {
        @if (c.points.length || c.followUpChecks.length) {
          <app-objective-chart [chart]="c" />
        } @else {
          <p class="muted">{{ 'iep.chart.empty' | transloco }}</p>
        }
      } @else if (chart.failed()) {
        <app-load-failed (retry)="chart.reload()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.close' | transloco }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 12px;
      overflow-wrap: anywhere;
    }
  `,
})
export class ObjectiveChartDialog {
  private readonly api = inject(IepApi);
  protected readonly of = inject<ObjectiveChartOf>(MAT_DIALOG_DATA);
  protected readonly chart = Loaded.now(() =>
    this.api.objectiveChart(this.of.iepId, this.of.objective.id),
  );
}
