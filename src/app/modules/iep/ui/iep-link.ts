import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import { IepPreparedFrom } from '../data-access/next-models';
import { IepIsolatedPipe } from './iep-ui';

/** Another IEP of the student, by its dates: "IEP from 12/03/2026 to 25/06/2026". */
@Component({
  selector: 'app-iep-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, RouterLink, TranslocoPipe],
  template: `
    @let i = iep();
    <a [routerLink]="['/iep/ieps', i.id]">{{
      'iep.next.link'
        | transloco
          : {
              start: (i.startDate | appDate | iepIsolated),
              end: (i.endDate | appDate | iepIsolated),
            }
    }}</a>
  `,
})
export class IepLink {
  readonly iep = input.required<Pick<IepPreparedFrom, 'id' | 'startDate' | 'endDate'>>();
}
