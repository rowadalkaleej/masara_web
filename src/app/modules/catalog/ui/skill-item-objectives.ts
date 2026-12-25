import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LoadFailed, LocalNamePipe, Tag } from '@shared';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { CatalogApi, LocalizedText, SkillItemObjective } from '../data-access/catalog.api';
import { ageRangeNames } from './age-text';
import { MasteryRule, masteryRuleText } from './objective-defaults';

/** What a weak point in this skill item is offered: its active objectives, each with its goal, defaults and suggestions. */
@Component({
  selector: 'app-skill-item-objectives',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, LocalNamePipe, LoadFailed, Tag],
  template: `
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      @for (o of objectives() ?? []; track o.id) {
        <article class="card">
          <h3>
            <a [routerLink]="['/catalog/objectives', o.id]">{{ text(o.performance) }}</a>
            @if (!o.isReviewed) {
              <app-tag tone="warning">{{ 'definitions.review.notReviewed' | transloco }}</app-tag>
            }
          </h3>
          <dl>
            <dt>{{ 'catalog.goals.singular' | transloco }}</dt>
            <dd>
              <a [routerLink]="['/catalog/goals', o.goal.id]">{{ o.goal | localName }}</a>
              <span class="muted"> · {{ o.goal.domain | localName }}</span>
            </dd>
            <dt>{{ 'catalog.fields.condition' | transloco }}</dt>
            <dd>{{ text(o.condition) }}</dd>
            <dt>{{ 'catalog.fields.criterion' | transloco }}</dt>
            <dd>{{ text(o.criterion) }}</dd>
            <dt>{{ 'catalog.fields.measurementType' | transloco }}</dt>
            <dd>{{ 'catalog.values.measurementTypes.' + o.measurementType | transloco }}</dd>
            <dt>{{ 'catalog.fields.target' | transloco }}</dt>
            <dd>
              <bdi dir="ltr">{{ target(o) }}</bdi>
            </dd>
            <dt>{{ 'catalog.fields.masteryRule' | transloco }}</dt>
            <dd>
              @if (o.masteryRule; as r) {
                {{ rule(r) }}
              } @else {
                <span class="muted">{{ 'catalog.objectives.templateRule' | transloco }}</span>
              }
            </dd>
            @if (o.suggestedStrategy; as s) {
              <dt>{{ 'catalog.fields.suggestedStrategy' | transloco }}</dt>
              <dd>
                <a [routerLink]="['/catalog/teaching-strategies', s.id]">{{ s | localName }}</a>
              </dd>
            }
            @if (o.suggestedFamilyActivity; as a) {
              <dt>{{ 'catalog.fields.suggestedFamilyActivity' | transloco }}</dt>
              <dd>{{ text(a) }}</dd>
            }
            <dt>{{ 'catalog.fields.ageRanges' | transloco }}</dt>
            <dd>{{ ages(o) }}</dd>
          </dl>
        </article>
      }
      @if (objectives()?.length === 0) {
        <p class="card">{{ 'catalog.objectives.noneLinked' | transloco }}</p>
      }
    }
  `,
  styles: `
    h3 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin: 0 0 12px;
      font-size: 15px;
    }
    dl {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) 1fr;
      gap: 6px 16px;
      margin: 0;
    }
    dt {
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
    }
    @media (max-width: 640px) {
      dl {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class SkillItemObjectives {
  private readonly api = inject(CatalogApi);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  /** The skill item. */
  readonly id = input.required<string>();

  protected readonly failed = signal(false);
  protected readonly reload = signal(0);
  /** Null until they are loaded. */
  protected readonly objectives = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) =>
        this.api.skillItemObjectives(id).pipe(
          tap(() => this.failed.set(false)),
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected text(value: LocalizedText): string {
    const [first, second] =
      this.language.code() === 'ar' ? [value.ar, value.en] : [value.en, value.ar];
    return first || second || '—';
  }

  protected target({ target, measurementType }: SkillItemObjective): string {
    if (target === null || target === undefined) return '—';
    return measurementType === 'PercentCorrect' ? `${target}%` : `${target}`;
  }

  protected ages({ ageRanges }: SkillItemObjective): string {
    return ageRangeNames(ageRanges, this.language.code(), (key) => this.transloco.translate(key));
  }

  protected rule(rule: MasteryRule): string {
    return masteryRuleText(rule, (key) => this.transloco.translate(key));
  }
}
