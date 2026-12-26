import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { EducationalDiagnosisSummary, MedicalDiagnosisItem } from '../data-access/models';

/**
 * One line for a Supervisor: a medical diagnosis that was added since the open educational diagnosis started, or for a
 * re-diagnosis since the one before it started, links to sections or items it does not have yet. Nothing shows until
 * the API says so.
 */
@Component({
  selector: 'app-newly-linked-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe],
  template: `
    <div role="status">
      @if (diagnosisId(); as id) {
        <p class="alert alert-info">
          {{ 'diagnosis.newlyLinked.note' | transloco }}
          <a [routerLink]="['/diagnosis/educational-diagnoses', id]">{{
            'diagnosis.newlyLinked.choose' | transloco
          }}</a>
        </p>
      }
    </div>
  `,
  styles: `
    p {
      margin-block: 16px 0;
    }
  `,
})
export class NewlyLinkedNote {
  private readonly api = inject(DiagnosisApi);

  readonly records = input.required<readonly MedicalDiagnosisItem[]>();
  /** Newest first, null until they are loaded. */
  readonly diagnoses = input.required<readonly EducationalDiagnosisSummary[] | null>();

  /** The open diagnosis and the medical ones that came too late for it, null when there are none. */
  private readonly toAsk = computed(
    () => {
      const open = this.diagnoses()?.find(
        (d) => d.state === 'InProgress' || d.state === 'Submitted',
      );
      if (!open) return null;
      // What came while the one before was open may not be in it.
      const before =
        open.purpose === 'ReDiagnosis' && this.diagnoses()!.find((d) => d.state === 'Approved');
      const since = (before || open).startedAt;
      const later = this.records().filter(
        (r) => r.state === 'Current' && Date.parse(r.enteredAt) >= Date.parse(since),
      );
      return later.length ? { id: open.id, later: later.map((r) => r.id).join() } : null;
    },
    // Only another set of them can have another answer.
    { equal: (a, b) => a?.id === b?.id && a?.later === b?.later },
  );

  protected readonly diagnosisId = toSignal(
    toObservable(this.toAsk).pipe(
      switchMap((ask) =>
        ask
          ? this.api.hasNewlyLinked(ask.id).pipe(
              map((has) => (has ? ask.id : null)),
              catchError(() => of(null)),
              startWith(null),
            )
          : of(null),
      ),
    ),
    { initialValue: null },
  );
}
