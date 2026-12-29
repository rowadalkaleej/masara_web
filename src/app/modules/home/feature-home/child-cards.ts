import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IepDayPipe } from '@modules/iep';
import { StudentNamePipe } from '@modules/students';
import { AppDatePipe, EmptyState, localText } from '@shared';
import { ChildLine, childCards } from '../data-access/child-cards';
import { HomeData, MyChild, NextSession } from '../data-access/models';

/** For a guardian: a card for each child, with what is new, what the school asks and what comes this week. */
@Component({
  selector: 'app-child-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    MatIcon,
    AppDatePipe,
    EmptyState,
    IepDayPipe,
    StudentNamePipe,
  ],
  template: `
    <h2>{{ 'home.myChildren' | transloco }}</h2>
    <div class="cards">
      @for (card of cards(); track card.child.studentId) {
        @let c = card.child;
        <section class="card child">
          <a class="who" [routerLink]="['/my-children', c.studentId]">
            <mat-icon svgIcon="person" aria-hidden="true" />
            <span>
              <h3>{{ c | studentName }}</h3>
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
              <a [routerLink]="line.link" [fragment]="line.fragment">
                <span>
                  @if (line.session; as s) {
                    {{ s.day | iepDay: 'dayAndMonth' }} · <bdi>{{ serviceOf(s) }}</bdi>
                  }
                  @if (textKey(line); as key) {
                    {{ key | transloco: { n: line.n } }}
                  }
                  @if (line.period; as p) {
                    · <bdi>{{ p.from | appDate }}</bdi> – <bdi>{{ p.to | appDate }}</bdi>
                  }
                  <span class="cdk-visually-hidden"> · {{ c | studentName }}</span>
                </span>
                <mat-icon class="forward" svgIcon="chevron_right" aria-hidden="true" />
              </a>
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
      line-height: 18px;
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
      line-height: 20px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    /* For a thumb. */
    .line a {
      min-block-size: 44px;
      color: var(--color-primary);
      font-weight: 500;
    }
    .forward {
      flex: none;
      color: var(--color-text-secondary);
    }
    .forward:dir(rtl) {
      transform: scaleX(-1);
    }
  `,
})
export class ChildCards {
  readonly data = input.required<HomeData>();

  protected readonly lang = inject(LanguageService).code;
  protected readonly cards = computed(() => childCards(this.data()));

  /** An applicant has no grade yet. */
  protected placeOf(child: MyChild): string {
    const grade = this.lang() === 'ar' ? child.gradeNameAr : child.gradeNameEn;
    return [grade, child.branchName].filter(Boolean).join(' · ');
  }

  protected serviceOf({ service }: NextSession): string {
    return localText(this.lang(), service);
  }

  protected textKey({ textKey, isPlural, n }: ChildLine): string | undefined {
    return isPlural ? `${textKey}.${new Intl.PluralRules(this.lang()).select(n ?? 0)}` : textKey;
  }
}
