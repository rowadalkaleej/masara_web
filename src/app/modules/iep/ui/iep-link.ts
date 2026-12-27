import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import { IepPreparedFrom } from '../data-access/next-models';

/** Another IEP of the student, by its dates: "IEP from 12/03/2026 to 25/06/2026". */
@Component({
  selector: 'app-iep-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, RouterLink, TranslocoPipe],
  template: `
    @let i = iep();
    <a [routerLink]="['/iep/ieps', i.id]">
      {{ 'iep.next.from' | transloco }}
      <bdi>{{ i.startDate | appDate }}</bdi>
      {{ 'iep.next.until' | transloco }}
      <bdi>{{ i.endDate | appDate }}</bdi>
    </a>
  `,
})
export class IepLink {
  readonly iep = input.required<Pick<IepPreparedFrom, 'id' | 'startDate' | 'endDate'>>();
}
