import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag, TextLangDirective } from '@shared';
import { MedicalDiagnosisItem } from '../data-access/models';
import { DX_STYLES, DxNamePipe } from '../ui/diagnosis-ui';
import { MedicalDiagnosisDetails } from '../ui/medical-diagnosis-details';

/**
 * One medical diagnosis on file: its state, category, who entered it and when, and what the outside report says. Its
 * report and files are projected below that, and buttons beside its name.
 */
@Component({
  selector: 'app-medical-diagnosis-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    DxNamePipe,
    MedicalDiagnosisDetails,
    Tag,
    TextLangDirective,
  ],
  template: `
    @let r = record();
    <div class="head">
      <h3>
        <bdi>{{ r.diagnosis | localName }}</bdi>
      </h3>
      <app-tag [tone]="r.state === 'Current' ? 'success' : 'neutral'">{{
        'diagnosis.medical.states.' + r.state | transloco
      }}</app-tag>
      @if (r.report !== 'OnFile') {
        <app-tag [tone]="r.report === 'Missing' ? 'waiting' : 'neutral'">{{
          'diagnosis.report.states.' + r.report | transloco
        }}</app-tag>
      }
      <div class="actions"><ng-content /></div>
    </div>
    <app-medical-diagnosis-details [record]="r">
      <dt>{{ 'diagnosis.medical.enteredBy' | transloco }}</dt>
      <dd>
        <bdi>{{ r.enteredBy | dxName }}</bdi> · <bdi>{{ r.enteredAt | appDate: 'datetime' }}</bdi>
      </dd>
      @if (r.noLongerAppliesAt) {
        <dt>{{ 'diagnosis.medical.noLongerApplies.markedBy' | transloco }}</dt>
        <dd>
          <bdi>{{ r.noLongerAppliesBy | dxName }}</bdi> ·
          <bdi>{{ r.noLongerAppliesAt | appDate: 'datetime' }}</bdi>
        </dd>
      }
    </app-medical-diagnosis-details>
    <ng-content select="app-report-expectation, app-medical-files" />
  `,
  styles: [
    DX_STYLES,
    `
      :host {
        display: block;
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-block-end: 12px;
      }
      h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        margin-inline-start: auto;
      }
    `,
  ],
})
export class MedicalDiagnosisRecord {
  readonly record = input.required<MedicalDiagnosisItem>();
}
