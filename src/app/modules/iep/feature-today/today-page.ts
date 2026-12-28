import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { Today } from './today';

/** The Today list on a page of its own. A session that runs has its own title. */
@Component({
  selector: 'app-today-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Today, TranslocoPipe],
  template: `
    @if (!isFilled()) {
      <app-page-header [title]="'iep.today.title' | transloco" />
    }
    <app-today [isPage]="true" (filled)="isFilled.set($event)" />
  `,
})
export class TodayPage {
  protected readonly isFilled = signal(false);
}
