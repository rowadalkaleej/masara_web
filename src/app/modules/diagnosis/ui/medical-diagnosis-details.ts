import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, TextLangDirective } from '@shared';
import { MedicalDiagnosisItem } from '../data-access/models';
import { DX_STYLES } from './diagnosis-ui';

type Details = Pick<
  MedicalDiagnosisItem,
  | 'category'
  | 'subtype'
  | 'severity'
  | 'diagnosedOn'
  | 'bodyType'
  | 'bodyName'
  | 'professionalName'
  | 'reportNumber'
  | 'reportDate'
  | 'recommendations'
> &
  // A guardian does not get these.
  Partial<Pick<MedicalDiagnosisItem, 'reportCode' | 'notes'>>;

/**
 * The category of a medical diagnosis and what its outside report says. What the record does not say is left out. More
 * terms (`dt` and `dd`) can be projected at the end.
 */
@Component({
  selector: 'app-medical-diagnosis-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, LocalNamePipe, TextLangDirective],
  template: `
    @let r = record();
    <dl class="fields">
      <dt>{{ 'diagnosis.medical.fields.category' | transloco }}</dt>
      <dd>
        <bdi>{{ r.category | localName }}</bdi>
      </dd>
      @if (r.subtype) {
        <dt>{{ 'diagnosis.medical.fields.subtype' | transloco }}</dt>
        <dd>
          <bdi>{{ r.subtype | localName }}</bdi>
        </dd>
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
        <dd class="text">
          <bdi>{{ field.text }}</bdi>
        </dd>
      }
      <ng-content />
    </dl>
  `,
  styles: [DX_STYLES],
})
export class MedicalDiagnosisDetails {
  readonly record = input.required<Details>();

  protected readonly texts = computed(() => {
    const { recommendations, notes } = this.record();
    return [
      { name: 'recommendations', text: recommendations },
      { name: 'notes', text: notes },
    ].filter((field) => field.text);
  });
}
