import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * One line above the layout that counts something and opens its page. It is no task. The text has a key for each plural form of the
 * language, with the number `n` in it. A mark can stand in it, after the text.
 */
@Component({
  selector: 'app-home-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatIcon],
  template: `
    <a class="card" [routerLink]="link()" [queryParams]="queryParams()">
      <mat-icon [svgIcon]="icon()" aria-hidden="true" />
      <span>{{ textKey() + '.' + form() | transloco: { n: count() } }}</span>
      <ng-content />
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
export class HomeLine {
  private readonly lang = inject(LanguageService).code;

  readonly link = input.required<string>();
  readonly queryParams = input<Record<string, string>>();
  readonly icon = input.required<string>();
  readonly textKey = input.required<string>();
  readonly count = input.required<number>();

  protected readonly form = computed(() => new Intl.PluralRules(this.lang()).select(this.count()));
}
