import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionEntryTabs,
  LoadFailed,
  LocalNamePipe,
  ReviewBadge,
  TextLangDirective,
  Sentence,
} from '@shared';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { CatalogApi, SkillItemObjective } from '../data-access/catalog.api';
import { ageRangeNames } from '../ui/age-text';
import { LocalTextPipe } from '../ui/local-text';
import { MasteryRule, masteryRuleText } from '../ui/objective-defaults';

/** What the page of a skill item shows beside its fields: its objectives. */
@Injectable()
export class SkillItemTabs implements DefinitionEntryTabs {
  readonly component = SkillItemObjectives;
  readonly tabs = signal([{ key: 'objectives', labelKey: 'catalog.objectives.title' }]);
  /** Nothing is changed on this tab. */
  readonly changes = signal(0);
  readonly id = signal('');

  read(_type: string, id: string): void {
    this.id.set(id);
  }
}

/** What a weak point in this skill item is offered: its active objectives, each with its goal, defaults and suggestions. */
@Component({
  selector: 'app-skill-item-objectives',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    LocalTextPipe,
    LoadFailed,
    ReviewBadge,
    MatProgressBar,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      @for (o of objectives(); track o.id) {
        <article class="card">
          <h3>
            <a [routerLink]="['/catalog/objectives', o.id]"
              ><bdi>{{ o.performance | localText }}</bdi></a
            >
            @if (!o.isReviewed) {
              <app-review-badge />
            }
          </h3>
          <dl>
            <dt>{{ 'catalog.goals.singular' | transloco }}</dt>
            <dd>
              <a [routerLink]="['/catalog/goals', o.goal.id]"
                ><bdi>{{ o.goal | localName }}</bdi></a
              >
              <span class="muted">
                · <bdi>{{ o.goal.domain | localName }}</bdi></span
              >
            </dd>
            <dt>{{ 'catalog.fields.condition' | transloco }}</dt>
            <dd>
              <bdi>{{ (o.condition | localText) || '—' }}</bdi>
            </dd>
            <dt>{{ 'catalog.fields.criterion' | transloco }}</dt>
            <dd>
              <bdi>{{ (o.criterion | localText) || '—' }}</bdi>
            </dd>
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
                <a [routerLink]="['/catalog/teaching-strategies', s.id]"
                  ><bdi>{{ s | localName }}</bdi></a
                >
              </dd>
            }
            @if (o.suggestedFamilyActivity; as a) {
              <dt>{{ 'catalog.fields.suggestedFamilyActivity' | transloco }}</dt>
              <dd>
                <bdi>{{ a | localText }}</bdi>
              </dd>
            }
            <dt>{{ 'catalog.fields.ageRanges' | transloco }}</dt>
            <dd><app-sentence [names]="ages(o)" /></dd>
          </dl>
        </article>
      } @empty {
        @if (objectives()) {
          <p class="card">{{ 'catalog.objectives.noneLinked' | transloco }}</p>
        } @else {
          <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
        }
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
      font-size: 17px;
      line-height: 24px;
    }
    dl {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) 1fr;
      gap: 8px 16px;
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
  private readonly page = inject(SkillItemTabs);

  /** The key of the only tab; unused here. */
  readonly tab = input<string>();

  protected readonly failed = signal(false);
  protected readonly reload = signal(0);
  /** Null until they are loaded. */
  protected readonly objectives = toSignal(
    combineLatest([toObservable(this.page.id), toObservable(this.reload)]).pipe(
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

  protected target({ target, measurementType }: SkillItemObjective): string {
    if (target === null || target === undefined) return '—';
    return measurementType === 'PercentCorrect' ? `${target}%` : `${target}`;
  }

  protected ages({ ageRanges }: SkillItemObjective): string {
    return ageRangeNames(ageRanges, this.language.code(), this.t);
  }

  protected rule(rule: MasteryRule): string {
    return masteryRuleText(rule, this.t, this.language.code());
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);
}
