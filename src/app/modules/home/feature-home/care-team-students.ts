import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, TextLangDirective } from '@shared';
import { CareTeamStudents } from '../data-access/models';

/** "My students" on either layout: the students whose care team the user is on. */
@Component({
  selector: 'app-care-team-students',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, LoadFailed, MatIcon, TextLangDirective],
  template: `
    @let page = students();
    <section class="card flush people care-team">
      <header class="hd">
        <h2>{{ 'home.careTeamStudents' | transloco }}</h2>
      </header>
      @if (failed()) {
        <app-load-failed class="failed" (retry)="retry.emit()" />
      }
      @for (s of page.items; track s.student.id) {
        <a [routerLink]="['/diagnosis/students', s.student.id]">
          <mat-icon svgIcon="person" aria-hidden="true" />
          <div>
            <p class="name">
              <bdi>{{
                lang() === 'ar'
                  ? s.student.fullNameAr
                  : (s.student.fullNameEn ?? s.student.fullNameAr)
              }}</bdi>
            </p>
            <p class="sub">
              <bdi dir="ltr">{{ s.student.studentNumber }}</bdi>
            </p>
          </div>
        </a>
      }
      @if (page.totalCount > page.items.length) {
        <a routerLink="/diagnosis/my-students">
          {{ 'home.links.allCareTeamStudents' | transloco }}
          <bdi dir="ltr">({{ page.totalCount }})</bdi>
        </a>
      }
    </section>
  `,
  styleUrl: './home.css',
})
export class CareTeamStudentsCard {
  protected readonly lang = inject(LanguageService).code;
  readonly students = input.required<CareTeamStudents>();
  /** They could not be read. */
  readonly failed = input(false);
  readonly retry = output<void>();
}
