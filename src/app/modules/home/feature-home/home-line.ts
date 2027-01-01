import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Sentence } from '@shared';

/** One line above the layout that says something and opens its page. It is no task. A mark can stand in it, after the text. */
@Component({
  selector: 'app-home-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatIcon, Sentence],
  template: `
    <a class="card" [routerLink]="link()" [queryParams]="queryParams()">
      <mat-icon [svgIcon]="icon()" aria-hidden="true" />
      <span><app-sentence [text]="text()" /></span>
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
  readonly link = input.required<string>();
  readonly queryParams = input<Record<string, string>>();
  readonly icon = input.required<string>();
  readonly text = input.required<string>();
}
