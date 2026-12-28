import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionScreenConfig,
  EmptyState,
  LoadFailed,
  PageHeader,
  Translate,
  listText,
  localName,
  translationChanges,
} from '@shared';
import { listAll } from '@shared/definitions-ui';
import { catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { CatalogApi } from '../data-access/catalog.api';
import { ageRangeNames } from '../ui/age-text';
import { CARDS_STYLES } from '../ui/entry-card';
import { TemplateCard } from '../ui/template-card';

const LIST = '/catalog/iep-templates';

/** The IEP templates as cards. Those of one Age range come with the ones for every age, its default first. */
@Component({
  selector: 'app-iep-templates-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LoadFailed,
    TemplateCard,
    MatButton,
    MatFormField,
    MatIcon,
    MatOption,
    MatProgressBar,
    MatSelect,
  ],
  template: `
    <app-page-header
      [title]="'catalog.iepTemplates.title' | transloco"
      [subtitle]="'catalog.iepTemplates.subtitle' | transloco"
    >
      <div actions>
        @if (canManage()) {
          <a matButton="filled" [routerLink]="[list, 'new']">
            <mat-icon svgIcon="add" /> {{ 'catalog.iepTemplates.new' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="alert alert-info">{{ 'catalog.iepTemplates.note' | transloco }}</div>
    @if (!canManage()) {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
    }

    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else if (!read()) {
      <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
    } @else {
      <div class="toolbar">
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'catalog.ageRanges.singular' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="chosen()"
              (ngModelChange)="show($event)"
              [aria-label]="'catalog.ageRanges.singular' | transloco"
              [placeholder]="'definitions.list.any' | transloco"
            >
              <mat-option [value]="null">{{ 'definitions.list.any' | transloco }}</mat-option>
              @for (r of ranges(); track r.id) {
                <mat-option [value]="r.id">{{ r.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        @if (chosen()) {
          <span class="muted hint">{{ 'catalog.iepTemplates.withEveryAge' | transloco }}</span>
        }
      </div>
      @if (rows().length) {
        <ul class="cards">
          @for (row of rows(); track row.template.id) {
            <li>
              <app-catalog-template-card
                [template]="row.template"
                [isStandard]="row.isStandard"
                [defaultOf]="row.defaultOf"
                [ages]="row.ages"
              />
            </li>
          }
        </ul>
      } @else {
        <div class="card">
          <app-empty-state [title]="'definitions.list.empty' | transloco" />
        </div>
      }
    }
  `,
  styles: [
    CARDS_STYLES,
    `
      .hint {
        padding-block-end: 8px;
      }
    `,
  ],
})
export class IepTemplatesPage {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly config = input.required<DefinitionScreenConfig>();
  /** Query parameter: the Age range of the templates shown. It is still there on the way back from a template. */
  readonly ageRange = input<string>();

  protected readonly list = LIST;
  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected readonly reload = signal(0);
  protected readonly failed = signal(false);

  /** Null until they are loaded. */
  protected readonly read = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() =>
        forkJoin({
          templates: listAll(this.definitions.for(this.config().type), { sort: 'code' }),
          ranges: listAll(this.definitions.for('catalog.age_range')),
          offered: this.api.offeredTemplates(),
        }).pipe(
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

  /** From the youngest. */
  protected readonly ranges = computed(() => {
    this.translations();
    return [...(this.read()?.ranges ?? [])]
      .sort((a, b) => Number(a.attributes['startMonths']) - Number(b.attributes['startMonths']))
      .map((r) => ({ id: r.id, name: ageRangeNames([r], this.language.code(), this.t) }));
  });
  /** Null for all of them, and for an Age range that is no longer there. */
  protected readonly chosen = computed(
    () => this.ranges().find((r) => r.id === this.ageRange())?.id ?? null,
  );

  protected readonly rows = computed(() => {
    this.translations();
    const { templates = [], offered = [], ranges = [] } = this.read() ?? {};
    const lang = this.language.code();
    const chosen = this.chosen();
    const defaults = new Map(offered.map((o) => [o.id, o.defaultOf]));
    return templates
      .map((template) => {
        const linked = template.links?.['ageRanges'] ?? [];
        const ids = defaults.get(template.id) ?? [];
        const names = ranges
          .filter((r) => ids.includes(r.id))
          .map((r) => localName(lang, r.nameAr, r.nameEn));
        const isStandard = !!this.config().alwaysActive?.(template);
        return {
          template,
          isStandard,
          fits: !chosen || !linked.length || linked.some((r) => r.id === chosen),
          // Without a chosen range the standard one comes first, else the default of the range.
          first: chosen ? ids.includes(chosen) : isStandard,
          ages: ageRangeNames(linked, lang, this.t),
          defaultOf: names.length ? listText(names, lang) : null,
        };
      })
      .filter((row) => row.fits)
      .sort((a, b) => Number(b.first) - Number(a.first));
  });

  protected show(ageRange: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.activated,
      queryParams: { ageRange },
      replaceUrl: true,
    });
  }

  private readonly t: Translate = (key, params) => this.transloco.translate(key, params);
}
