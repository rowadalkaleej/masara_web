import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IepDayPipe } from '@modules/iep';
import { StudentNamePipe } from '@modules/students';
import {
  AppDatePipe,
  CountTextPipe,
  EmptyState,
  LoadFailed,
  localText,
  TextLangDirective,
  joinNames,
  Sentence,
} from '@shared';
import { childCards, linesFailed } from '../data-access/child-cards';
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
    CountTextPipe,
    EmptyState,
    IepDayPipe,
    LoadFailed,
    StudentNamePipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h2>{{ 'home.myChildren' | transloco }}</h2>
    @if (childrenFailed()) {
      <app-load-failed (retry)="retry.emit()" />
    } @else if (linesFailed()) {
      <app-load-failed textKey="home.failed.cards" (retry)="retry.emit()" />
    }
    <div class="cards">
      @for (card of cards(); track card.child.studentId) {
        @let c = card.child;
        <section class="card child">
          <a class="who" [routerLink]="['/my-children', c.studentId]">
            <mat-icon svgIcon="person" aria-hidden="true" />
            <span>
              <h3>
                <bdi>{{ c | studentName }}</bdi>
              </h3>
              <span class="sub"><app-sentence [names]="placeOf(c)" /></span>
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
                  @if (line.textKey; as key) {
                    {{ line.isPlural ? (line.n ?? 0 | countText: key) : (key | transloco) }}
                  }
                  @if (line.period; as p) {
                    · <bdi>{{ p.from | appDate }}</bdi> – <bdi>{{ p.to | appDate }}</bdi>
                  }
                  <span class="cdk-visually-hidden">
                    · <bdi>{{ c | studentName }}</bdi></span
                  >
                </span>
                <mat-icon class="forward" svgIcon="chevron_right" aria-hidden="true" />
              </a>
            </div>
          }
        </section>
      } @empty {
        @if (!childrenFailed()) {
          <section class="card">
            <app-empty-state [title]="'home.empty.children' | transloco" />
          </section>
        }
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
    app-load-failed {
      display: block;
      margin-block-end: 12px;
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
  readonly retry = output<void>();

  protected readonly lang = inject(LanguageService).code;
  protected readonly cards = computed(() => childCards(this.data()));
  protected readonly childrenFailed = computed(() => this.data().failed.includes('children'));
  protected readonly linesFailed = computed(() => linesFailed(this.data()));

  /** An applicant has no grade yet. */
  protected placeOf(child: MyChild): string {
    const grade = { ar: child.gradeNameAr, en: child.gradeNameEn };
    const branch = { ar: child.branchNameAr, en: child.branchNameEn };
    return joinNames(
      [grade, branch].map((name) => localText(this.lang(), name)),
      ' · ',
    );
  }

  protected serviceOf({ service }: NextSession): string {
    return localText(this.lang(), service);
  }
}
