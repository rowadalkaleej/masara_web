import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag } from '@shared';
import { MedicalDiagnosisItem } from '../data-access/models';
import { DX_STYLES, DxNamePipe } from '../ui/diagnosis-ui';

/**
 * One medical diagnosis on file: its state, category, who entered it and when, and what the outside report says. What
 * the record does not say is left out. Its report and files are projected below that, and buttons beside its name.
 */
@Component({
  selector: 'app-medical-diagnosis-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, LocalNamePipe, DxNamePipe, Tag],
  template: `
    @let r = record();
    <div class="head">
      <h3>{{ r.diagnosis | localName }}</h3>
      <app-tag [tone]="r.state === 'Current' ? 'success' : 'neutral'">{{
        'diagnosis.medical.states.' + r.state | transloco
      }}</app-tag>
      @if (r.report !== 'OnFile') {
        <app-tag [tone]="r.report === 'Missing' ? 'warning' : 'neutral'">{{
          'diagnosis.report.states.' + r.report | transloco
        }}</app-tag>
      }
      <div class="actions"><ng-content /></div>
    </div>
    <dl class="fields">
      <dt>{{ 'diagnosis.medical.fields.category' | transloco }}</dt>
      <dd>{{ r.category | localName }}</dd>
      @if (r.subtype) {
        <dt>{{ 'diagnosis.medical.fields.subtype' | transloco }}</dt>
        <dd>{{ r.subtype | localName }}</dd>
      }
      @if (r.severity) {
        <dt>{{ 'diagnosis.medical.fields.severity' | transloco }}</dt>
        <dd>{{ 'diagnosis.medical.severities.' + r.severity | transloco }}</dd>
      }
      @if (r.reportCode) {
        <dt>{{ 'diagnosis.medical.fields.reportCode' | transloco }}</dt>
        <dd>
          <bdi>{{ r.reportCode }}</bdi>
        </dd>
      }
      @if (r.diagnosedOn) {
        <dt>{{ 'diagnosis.medical.fields.diagnosedOn' | transloco }}</dt>
        <dd>
          <bdi>{{ r.diagnosedOn | appDate }}</bdi>
        </dd>
      }
      @if (r.bodyType || r.bodyName) {
        <dt>{{ 'diagnosis.medical.body' | transloco }}</dt>
        <dd>
          @if (r.bodyType) {
            {{ 'diagnosis.medical.bodyTypes.' + r.bodyType | transloco }}
          }
          @if (r.bodyType && r.bodyName) {
            ·
          }
          <bdi>{{ r.bodyName }}</bdi>
        </dd>
      }
      @if (r.professionalName) {
        <dt>{{ 'diagnosis.medical.fields.professionalName' | transloco }}</dt>
        <dd>
          <bdi>{{ r.professionalName }}</bdi>
        </dd>
      }
      @if (r.reportNumber) {
        <dt>{{ 'diagnosis.medical.fields.reportNumber' | transloco }}</dt>
        <dd>
          <bdi>{{ r.reportNumber }}</bdi>
        </dd>
      }
      @if (r.reportDate) {
        <dt>{{ 'diagnosis.medical.fields.reportDate' | transloco }}</dt>
        <dd>
          <bdi>{{ r.reportDate | appDate }}</bdi>
        </dd>
      }
      @for (field of texts(); track field.name) {
        <dt>{{ 'diagnosis.medical.fields.' + field.name | transloco }}</dt>
        <dd class="text" dir="auto">{{ field.text }}</dd>
      }
      <dt>{{ 'diagnosis.medical.enteredBy' | transloco }}</dt>
      <dd>
        {{ r.enteredBy | dxName }} · <bdi>{{ r.enteredAt | appDate: 'datetime' }}</bdi>
      </dd>
      @if (r.noLongerAppliesAt) {
        <dt>{{ 'diagnosis.medical.noLongerApplies.markedBy' | transloco }}</dt>
        <dd>
          {{ r.noLongerAppliesBy | dxName }} ·
          <bdi>{{ r.noLongerAppliesAt | appDate: 'datetime' }}</bdi>
        </dd>
      }
    </dl>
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
        margin-inline-start: auto;
      }
    `,
  ],
})
export class MedicalDiagnosisRecord {
  readonly record = input.required<MedicalDiagnosisItem>();

  protected readonly texts = computed(() => {
    const { recommendations, notes } = this.record();
    return [
      { name: 'recommendations', text: recommendations },
      { name: 'notes', text: notes },
    ].filter((field) => field.text);
  });
}
