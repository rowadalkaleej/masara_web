import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Tag,
  translationChanges,
  Skeleton,
  TextLangDirective,
} from '@shared';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { ChecklistsApi } from '../data-access/checklists.api';
import { masteryRuleText } from '../ui/objective-defaults';
import { ChecklistSections } from './checklist-sections';
import { CATALOG_ABOVE } from '../ui/pages-above';

/** One version of a checklist, to read only: with the name, the mastery rule and the items it has or had. */
@Component({
  selector: 'app-checklist-version-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    PageHeader,
    LoadFailed,
    Tag,
    ChecklistSections,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    @if (version(); as v) {
      <app-page-header
        [title]="v | localName"
        [subtitle]="'catalog.checklists.version' | transloco: { n: v.number }"
        [above]="above()"
      >
      </app-page-header>
      <div class="alert alert-info">
        {{
          (v.isCurrent ? 'catalog.checklists.currentNote' : 'catalog.checklists.earlierNote')
            | transloco
        }}
      </div>
      <dl class="card">
        <dt>{{ 'definitions.fields.status' | transloco }}</dt>
        <dd class="tags">
          <app-tag [tone]="v.isCurrent ? 'information' : 'neutral'">{{
            (v.isCurrent ? 'catalog.checklists.current' : 'catalog.checklists.earlier') | transloco
          }}</app-tag>
          @if (v.isUsed) {
            <app-tag>{{ 'catalog.checklists.used' | transloco }}</app-tag>
          }
        </dd>
        @if (v.descriptionAr || v.descriptionEn) {
          <dt>{{ 'definitions.fields.description' | transloco }}</dt>
          <dd>
            @if (v.descriptionAr) {
              <p lang="ar" dir="rtl">{{ v.descriptionAr }}</p>
            }
            @if (v.descriptionEn) {
              <p lang="en" dir="ltr">{{ v.descriptionEn }}</p>
            }
          </dd>
        }
        <dt>{{ 'catalog.fields.discipline' | transloco }}</dt>
        <dd>
          <a [routerLink]="['/catalog/disciplines', v.discipline.id]"
            ><bdi>{{ v.discipline | localName }}</bdi></a
          >
        </dd>
        <dt>{{ 'catalog.fields.masteryRule' | transloco }}</dt>
        <dd>
          <bdi>{{ rule() }}</bdi>
        </dd>
        <dt>{{ 'definitions.fields.createdAt' | transloco }}</dt>
        <dd>{{ v.createdAt | appDate }}</dd>
      </dl>
      <app-checklist-sections [sections]="v.sections" [linked]="v.isCurrent" />
    } @else if (failed()) {
      <app-page-header [title]="'catalog.checklists.title' | transloco" [above]="above()" />
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    dl {
      display: grid;
      grid-template-columns: minmax(10rem, 14rem) 1fr;
      gap: 8px 16px;
      margin: 0 0 16px;
    }
    dt {
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
    }
    dd p {
      margin: 0 0 4px;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    @media (max-width: 640px) {
      dl {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ChecklistVersionPage {
  private readonly api = inject(ChecklistsApi);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly language = inject(LanguageService);

  /** From the route: the checklist, and the number of its version. */
  readonly id = input.required<string>();
  readonly number = input.required<string>();
  protected readonly above = computed(() => [
    CATALOG_ABOVE,
    { labelKey: 'catalog.checklists.title', link: '/catalog/checklists' },
    { labelKey: 'catalog.checklists.singular', link: ['/catalog/checklists', this.id()] },
  ]);

  protected readonly reload = signal(0);
  protected readonly failed = signal(false);
  protected readonly version = toSignal(
    combineLatest([
      toObservable(this.id),
      toObservable(this.number),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([id, number]) =>
        this.api.version(id, number).pipe(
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

  protected readonly rule = computed(() => {
    this.translations();
    const version = this.version();
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate<string>(key, params);
    return version && masteryRuleText(version.masteryRule, t, this.language.code());
  });
}
