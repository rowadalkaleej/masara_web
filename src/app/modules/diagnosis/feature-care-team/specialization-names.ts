import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, TextLangDirective } from '@shared';
import { CatalogName } from '../data-access/models';

/** The specializations a staff member holds, or that none is recorded. */
@Component({
  selector: 'app-specialization-names',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, TextLangDirective],
  template: `
    @for (s of specializations(); track s.id; let last = $last) {
      <bdi>{{ s | localName }}</bdi>
      @if (!last) {
        ·
      }
    } @empty {
      <span class="muted">{{ 'diagnosis.careTeam.noSpecialization' | transloco }}</span>
    }
  `,
})
export class SpecializationNames {
  readonly specializations = input.required<readonly CatalogName[]>();
}
