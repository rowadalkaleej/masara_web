import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, TextLangDirective, Sentence } from '@shared';

/** The grid that entry cards stand in: one column on a phone. */
export const CARDS_STYLES = `
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
`;

/** An entry as a card: its name, its marks (projected), a text and some facts. The whole card opens the entry's page. */
@Component({
  selector: 'app-entry-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, LocalNamePipe, MatIcon, TextLangDirective, Sentence],
  template: `
    <article class="card">
      <div class="name" role="heading" [attr.aria-level]="level()">
        <bdi>{{ entry() | localName }}</bdi>
      </div>
      <div class="marks"><ng-content /></div>
      <p class="note">
        <bdi>{{ note() }}</bdi>
      </p>
      <dl>
        @for (fact of facts(); track fact.labelKey) {
          <dt>{{ fact.labelKey | transloco }}</dt>
          <dd>
            <app-sentence [names]="fact.text" />
          </dd>
        }
      </dl>
      <a [routerLink]="[route(), entry().id]">
        {{ 'catalog.cards.details' | transloco }}
        <bdi class="cdk-visually-hidden">{{ entry() | localName }}</bdi>
        <mat-icon svgIcon="arrow_forward" class="masara-icon-sm" />
      </a>
    </article>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      block-size: 100%;
    }
    .card {
      position: relative;
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .name {
      font-size: 17px;
      font-weight: 700;
      line-height: 24px;
      color: var(--color-primary-ink);
      overflow-wrap: anywhere;
    }
    .marks {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      margin-block-start: 4px;
      overflow-wrap: anywhere;
    }
    .note {
      margin: 8px 0 12px;
      overflow-wrap: anywhere;
    }
    dl {
      display: grid;
      grid-template-columns: minmax(5rem, max-content) minmax(0, 1fr);
      gap: 4px 12px;
      margin: auto 0 0;
      padding-block-start: 8px;
      border-block-start: 1px solid var(--color-border);
      line-height: 21px;
    }
    dt {
      font-size: 13px;
      font-weight: 500;
      line-height: 20px;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    a {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-block-start: 12px;
      font-weight: 500;
      text-decoration: none;
    }
    /* The link covers the card, so that a tap anywhere on it opens the page. */
    a::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: var(--radius-md);
    }
    a:focus-visible {
      outline: none;
    }
    a:focus-visible::after {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
    .card:hover {
      background: var(--color-surface-muted);
    }
    mat-icon:dir(rtl) {
      transform: scaleX(-1);
    }
  `,
})
export class EntryCard {
  readonly entry = input.required<{ id: string; nameAr: string; nameEn: string }>();
  /** Of the entry's list. */
  readonly route = input.required<string>();
  readonly note = input.required<string>();
  readonly facts = input.required<readonly { labelKey: string; text: string }[]>();
  /** Of the heading, by where the card stands on the page. */
  readonly level = input(2);
}
