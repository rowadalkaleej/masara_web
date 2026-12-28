import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, EmptyState } from '@shared';
import { ChildLineItem, childCards } from '../data-access/child-cards';
import { HomeData, MyChild } from '../data-access/models';

/** For a guardian: a card for each child, with what is new, what the school asks and what comes this week. */
@Component({
  selector: 'app-child-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatIcon, AppDatePipe, EmptyState],
  template: `
    <h2>{{ 'home.myChildren' | transloco }}</h2>
    <div class="cards">
      @for (card of cards(); track card.child.studentId) {
        @let c = card.child;
        <section class="card child">
          <a class="who" [routerLink]="['/my-children', c.studentId]">
            <mat-icon svgIcon="person" aria-hidden="true" />
            <span>
              <h3>{{ nameOf(c) }}</h3>
              <span class="sub">{{ placeOf(c) }}</span>
            </span>
          </a>
          @for (line of card.lines; track line.key) {
            <div
              class="line"
              [class]="line.key"
              role="group"
              [attr.aria-label]="'home.card.' + line.key | transloco"
            >
              <span class="label" aria-hidden="true">{{
                'home.card.' + line.key | transloco
              }}</span>
              @for (item of line.items; track $index) {
                <a [routerLink]="item.link" [fragment]="item.fragment">
                  <span>
                    {{ textKey(item) | transloco: { n: item.n } }}
                    @if (item.period; as p) {
                      · <bdi>{{ p.from | appDate }}</bdi> – <bdi>{{ p.to | appDate }}</bdi>
                    }
                    <span class="cdk-visually-hidden">
                      @if (item.title) {
                        · <bdi>{{ item.title }}</bdi>
                      }
                      · {{ nameOf(c) }}</span
                    >
                  </span>
                  <mat-icon class="flip" svgIcon="chevron_left" aria-hidden="true" />
                </a>
              }
            </div>
          }
        </section>
      } @empty {
        <section class="card">
          <app-empty-state [title]="'home.empty.children' | transloco" />
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 16px;
    }
    h2 {
      margin-block: 0 12px;
      font-size: 17px;
      line-height: 24px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
      gap: 16px;
      align-items: start;
    }
    .card {
      margin: 0;
    }
    .child {
      padding: 0;
      overflow: hidden;
    }
    a {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-inline: 16px;
      color: inherit;
      text-decoration: none;
    }
    a:hover {
      background: var(--color-surface-muted);
    }
    a:focus-visible {
      outline-offset: -2px;
    }
    a > span {
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .who {
      padding-block: 12px;
    }
    h3 {
      margin: 0;
      font-size: 17px;
      line-height: 24px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    .sub {
      font-size: 12px;
      color: var(--color-text-secondary);
    }
    .line {
      border-block-start: 1px solid var(--color-border);
      padding-block: 8px 4px;
    }
    .label {
      display: block;
      padding-inline: 16px;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    /* For a thumb. */
    .line a {
      min-block-size: 44px;
      color: var(--color-primary);
      font-weight: 500;
    }
    .flip {
      flex: none;
      color: var(--color-text-secondary);
    }
    :host-context([dir='ltr']) .flip {
      transform: scaleX(-1);
    }
  `,
})
export class ChildCards {
  readonly data = input.required<HomeData>();

  protected readonly lang = inject(LanguageService).code;
  protected readonly cards = computed(() => childCards(this.data()));

  protected nameOf(child: MyChild): string {
    return this.lang() === 'ar' ? child.fullNameAr : (child.fullNameEn ?? child.fullNameAr);
  }

  /** An applicant has no grade yet. */
  protected placeOf(child: MyChild): string {
    const grade = this.lang() === 'ar' ? child.gradeNameAr : child.gradeNameEn;
    return [grade, child.branchName].filter(Boolean).join(' · ');
  }

  protected textKey({ textKey, isPlural, n }: ChildLineItem): string {
    return isPlural ? `${textKey}.${new Intl.PluralRules(this.lang()).select(n ?? 0)}` : textKey;
  }
}
