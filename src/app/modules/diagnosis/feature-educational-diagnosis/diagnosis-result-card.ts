import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, TextLangDirective } from '@shared';
import { DiagnosisResult } from '../data-access/models';
import { DX_STYLES, DxNamePipe } from '../ui/diagnosis-ui';

/** What a Supervisor recorded when approving an educational diagnosis. It never changes. */
@Component({
  selector: 'app-diagnosis-result-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, LocalNamePipe, DxNamePipe, TextLangDirective],
  template: `
    @let r = result();
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.approval.result' | transloco }}</h2>
      <dl class="fields">
        <dt>{{ 'diagnosis.approval.category' | transloco }}</dt>
        <dd>
          <bdi>{{ r.category | localName }}</bdi>
        </dd>
        <dt>{{ 'diagnosis.approval.degree' | transloco }}</dt>
        <dd class="degree">
          {{ r.degree ? ('diagnosis.approval.degrees.' + r.degree | transloco) : '—' }}
        </dd>
        <dt>{{ 'diagnosis.approval.outcome' | transloco }}</dt>
        <dd>{{ 'diagnosis.approval.outcomes.' + r.outcome | transloco }}</dd>
        @if (r.outcome === 'UnderObservation') {
          <dt>{{ 'diagnosis.approval.reviewDate' | transloco }}</dt>
          <dd>
            <bdi>{{ r.reviewDate | appDate }}</bdi>
          </dd>
        }
        <dt>{{ 'diagnosis.approval.recommendations' | transloco }}</dt>
        <dd class="text" [attr.dir]="r.recommendations ? 'auto' : null">
          {{ r.recommendations || '—' }}
        </dd>
        <dt>{{ 'diagnosis.approval.approvedBy' | transloco }}</dt>
        <dd>
          <bdi>{{ r.approvedBy | dxName }}</bdi> ·
          <bdi>{{ r.approvedAt | appDate: 'datetime' }}</bdi>
        </dd>
      </dl>
      <p class="muted">{{ 'diagnosis.approval.decisionsHint' | transloco }}</p>
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      .muted {
        margin: 12px 0 0;
      }
    `,
  ],
})
export class DiagnosisResultCard {
  readonly result = input.required<DiagnosisResult>();
}
