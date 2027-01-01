import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Sentence } from '../sentence/sentence';
import { TextLangDirective } from '../../directives/text-lang.directive';

/** A page above the current one, as a link in the title bar. */
export interface PageAbove {
  /** Translation key of its title. */
  labelKey?: string;
  /** Its title as it is, such as the name of a person. */
  label?: string;
  link: string | readonly unknown[];
  /** Left out for who holds none of these. */
  anyOf?: readonly string[];
}

/** Solid navy title bar (redesign option A): page title, optional subtitle, and end-aligned actions
 * (`<div actions>…</div>`); a filled action turns gold. Above the title stand the pages `above` this one, as links. The bar is attached under the top bar, full width and
 * square (design rules §1), by cancelling the page padding the shell (or module layout) sets. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Sentence, TextLangDirective, TranslocoPipe],
  template: `
    <header class="ph">
      <div>
        @if (pages().length) {
          <nav [attr.aria-label]="'layout.pagesAbove' | transloco">
            <ol role="list">
              @for (page of pages(); track $index) {
                <li>
                  <a [routerLink]="page.link"
                    ><bdi>{{ page.labelKey ? (page.labelKey | transloco) : page.label }}</bdi></a
                  >
                </li>
              }
            </ol>
          </nav>
        }
        <!-- Has the focus when the last button of the bar goes away with what was done. -->
        <h1 tabindex="-1">
          <bdi><app-sentence [text]="title()" /></bdi>
        </h1>
        @if (subtitle()) {
          <p>
            <bdi><app-sentence [text]="subtitle()!" /></bdi>
          </p>
        }
      </div>
      <div class="ph-actions"><ng-content select="[actions]" /></div>
    </header>
  `,
  styles: `
    .ph {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-block: calc(-1 * var(--page-pad-block-start, 0px)) 16px;
      margin-inline: calc(-1 * var(--page-pad-inline, 0px));
      padding-block: 16px;
      padding-inline: var(--page-pad-inline, 24px);
      border-radius: 0;
      background: var(--color-primary);
      color: #fff;
    }
    ol {
      display: flex;
      flex-wrap: wrap;
      list-style: none;
      margin: 0;
      padding: 0;
      font-size: 13px;
      line-height: 20px;
      color: #c9d3ec;
    }
    li:not(:last-child)::after {
      content: '/' / '';
      margin-inline: 8px;
    }
    li a {
      /* A finger or an unsteady hand needs 24 px. */
      display: inline-block;
      padding-block: 2px;
      color: inherit;
      text-underline-offset: 3px;
    }
    li a:hover {
      color: #fff;
    }
    h1:focus-visible,
    li a:focus-visible {
      outline-color: var(--color-gold);
    }
    h1 {
      margin: 0;
      font-size: 22px;
      line-height: 1.35;
      font-weight: 700;
    }
    p {
      margin-block: 2px 0;
      font-size: 14px;
      color: #c9d3ec;
    }
    .ph-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      /* Buttons in the navy bar: filled = gold with navy text, others white on navy. */
      --mat-button-filled-container-color: var(--color-gold);
      --mat-button-filled-label-text-color: var(--color-primary-ink);
      --mat-button-outlined-label-text-color: #fff;
      --mat-button-outlined-outline-color: rgb(255 255 255 / 55%);
      --mat-button-text-label-text-color: #fff;
      --mat-button-tonal-container-color: rgb(255 255 255 / 14%);
      --mat-button-tonal-label-text-color: #fff;
      --mat-icon-button-icon-color: #fff;
      --mat-button-outlined-disabled-label-text-color: rgb(255 255 255 / 70%);
      --mat-button-outlined-disabled-outline-color: rgb(255 255 255 / 35%);
      --mat-button-text-disabled-label-text-color: rgb(255 255 255 / 70%);
      --mat-button-filled-disabled-container-color: rgb(255 255 255 / 14%);
      --mat-button-filled-disabled-label-text-color: rgb(255 255 255 / 70%);
      --mat-icon-button-disabled-icon-color: rgb(255 255 255 / 70%);
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  /** The pages above this one, from the top down. */
  readonly above = input<readonly PageAbove[]>([]);

  private readonly injector = inject(Injector);
  protected readonly pages = computed(() =>
    this.above().filter(
      // Looked up only by a page that asks for a permission.
      ({ anyOf }) => !anyOf || this.injector.get(AuthService).hasPermissionAny(anyOf),
    ),
  );
}
