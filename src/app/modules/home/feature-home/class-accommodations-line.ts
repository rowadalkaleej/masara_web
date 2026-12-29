import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CountTextPipe, Tag } from '@shared';
import { StudentInClass } from '../data-access/models';
import { HomeLine } from './home-line';

/** For a teacher: how many students in their groups have accommodations, and whether something is new. It opens the list. */
@Component({
  selector: 'app-class-accommodations-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountTextPipe, TranslocoPipe, HomeLine, Tag],
  template: `
    <app-home-line
      link="/iep/accommodations"
      icon="school"
      [text]="students().length | countText: 'home.classAccommodations'"
    >
      @if (hasNews()) {
        <app-tag tone="information">{{ 'home.classAccommodations.news' | transloco }}</app-tag>
      }
    </app-home-line>
  `,
})
export class ClassAccommodationsLine {
  readonly students = input.required<readonly StudentInClass[]>();

  protected readonly hasNews = computed(() =>
    this.students().some((s) => s.accommodations.some((a) => a.mark)),
  );
}
