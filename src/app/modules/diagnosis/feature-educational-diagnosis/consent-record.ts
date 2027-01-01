import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FileAccess, StoredFile, TextLangDirective } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { Consent } from '../data-access/models';
import { DX_STYLES, DxNamePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';

/** One saved consent with its file, the current one or one that was replaced. */
@Component({
  selector: 'app-consent-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DxNamePipe, StoredFile, TextLangDirective],
  template: `
    <dl class="fields">
      <dt>{{ 'diagnosis.consent.date' | transloco }}</dt>
      <dd>{{ consent().consentDate | appDate }}</dd>
      <dt>{{ 'diagnosis.consent.file' | transloco }}</dt>
      <dd><app-stored-file [file]="file()" /></dd>
      <dt>{{ 'diagnosis.consent.recordedBy' | transloco }}</dt>
      <dd>
        <bdi>{{ consent().recordedBy | dxName }}</bdi> ·
        <bdi>{{ consent().recordedAt | appDate: 'datetime' }}</bdi>
      </dd>
      @if (replacedAt(); as at) {
        <dt>{{ 'diagnosis.consent.replacedAt' | transloco }}</dt>
        <dd>
          <bdi>{{ at | appDate: 'datetime' }}</bdi>
        </dd>
      }
    </dl>
  `,
  styles: DX_STYLES,
})
export class ConsentRecord {
  private readonly api = inject(DiagnosisApi);

  readonly diagnosisId = input.required<string>();
  readonly consent = input.required<Consent>();
  /** Null for the current one. */
  readonly replacedAt = input<string | null>(null);
  readonly canSeeOpenings = input.required<boolean>();

  protected readonly file = computed<FileAccess>(() => {
    const { id, fileName } = this.consent();
    const diagnosisId = this.diagnosisId();
    return {
      id,
      fileName,
      read: () => this.api.consentFile(diagnosisId, id),
      openings: this.canSeeOpenings() ? () => this.api.consentOpenings(diagnosisId, id) : null,
      // The error body of a file request is not read as JSON, so its code is lost: go by the status.
      errorKey: (e) =>
        e.status === 404 ? 'diagnosis.errors.consent.not_found' : diagnosisErrorKey(e),
    };
  });
}
