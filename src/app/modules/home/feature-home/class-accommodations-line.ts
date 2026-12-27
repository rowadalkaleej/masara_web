import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '@shared';
import { StudentInClass } from '../data-access/models';

/** For a teacher: how many students in their groups have accommodations, and whether something is new. It opens the list, and is
 * no task. */
@Component({
  selector: 'app-class-accommodations-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatIcon, Tag],
  template: `
    <a class="card" routerLink="/iep/accommodations">
      <mat-icon svgIcon="school" aria-hidden="true" />
      <span>{{ 'home.classAccommodations.' + form() | transloco: { n: students().length } }}</span>
      @if (hasNews()) {
        <app-tag tone="gold">{{ 'home.classAccommodations.news' | transloco }}</app-tag>
      }
    </a>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 16px;
    }
    a {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      color: var(--color-primary);
      font-weight: 500;
      text-decoration: none;
    }
    a:hover {
      background: var(--color-surface-muted);
    }
    span {
      min-inline-size: 0;
    }
  `,
})
export class ClassAccommodationsLine {
  private readonly lang = inject(LanguageService).code;

  readonly students = input.required<readonly StudentInClass[]>();

  /** The plural form of the language. */
  protected readonly form = computed(() =>
    new Intl.PluralRules(this.lang()).select(this.students().length),
  );
  protected readonly hasNews = computed(() =>
    this.students().some((s) => s.accommodations.some((a) => a.mark)),
  );
}
