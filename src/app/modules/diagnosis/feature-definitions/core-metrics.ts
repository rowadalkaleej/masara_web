import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { MetricsEditor } from './metrics-editor';

/** The shared core metrics every evaluation starts with (E7): the school's IEP sheet headings. */
@Component({
  selector: 'app-dx-core-metrics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, MetricsEditor],
  template: `
    <app-page-header
      [title]="'diagnosis.metrics.coreTitle' | transloco"
      [subtitle]="'diagnosis.metrics.coreSubtitle' | transloco"
    />
    <div class="card">
      <app-dx-metrics-editor [diagnosisId]="null" />
    </div>
  `,
})
export class CoreMetrics {}
