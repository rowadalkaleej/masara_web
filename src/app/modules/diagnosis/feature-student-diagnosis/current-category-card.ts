import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, TextLangDirective } from '@shared';
import { CurrentCategory } from '../data-access/models';
import { DX_STYLES } from '../ui/diagnosis-ui';

/** The student's category and degree now, with the approved educational diagnosis they come from. */
@Component({
  selector: 'app-current-category-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, AppDatePipe, LocalNamePipe, TextLangDirective],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.current.title' | transloco }}</h2>
      @if (current(); as c) {
        <dl class="fields">
          <dt>{{ 'diagnosis.approval.category' | transloco }}</dt>
          <dd>
            <bdi>{{ c.category | localName }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.approval.degree' | transloco }}</dt>
          <dd class="degree">
            {{ c.degree ? ('diagnosis.approval.degrees.' + c.degree | transloco) : '—' }}
          </dd>
          <dt>{{ 'diagnosis.current.from' | transloco }}</dt>
          <dd>
            <a [routerLink]="['/diagnosis/educational-diagnoses', c.educationalDiagnosisId]">
              {{ 'diagnosis.current.approvedOn' | transloco }}
              <bdi>{{ c.approvedAt | appDate }}</bdi>
            </a>
          </dd>
        </dl>
      } @else {
        <p class="muted">{{ 'diagnosis.current.none' | transloco }}</p>
      }
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      .muted {
        margin: 0;
      }
    `,
  ],
})
export class CurrentCategoryCard {
  /** Null while no educational diagnosis of the student is approved. */
  readonly current = input.required<CurrentCategory | null>();
}
