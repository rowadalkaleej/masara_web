import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionTypes,
  FormField,
  LoadFailed,
  LocalNamePipe,
  Tag,
  TextLangDirective,
  Sentence,
} from '@shared';
import { listAll } from '@shared/definitions-ui';
import { Observable, catchError, forkJoin, map, of, tap } from 'rxjs';
import { AgeRangeLinks, CatalogApi } from '../data-access/catalog.api';
import { ageSpanText, ageText } from '../ui/age-text';
import { CARDS_STYLES } from '../ui/entry-card';
import { ENTRY_STYLES, EntryFrame } from '../ui/entry-frame';
import { EntryNames } from '../ui/entry-names';
import { EntryPage } from '../ui/entry-page';
import { TemplateCard } from '../ui/template-card';
import { Ages, LAST_MONTH, Move, Span, moveTo, toSpans } from './spans';

const TEMPLATE = 'catalog.iep_template';
type End = 'startMonths' | 'endMonths';

/**
 * An Age range: its ages, what is linked to it, and its templates as cards. While its ages are changed, the page says
 * which range they overlap, and which one moves along.
 */
@Component({
  selector: 'app-age-range-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    EntryFrame,
    EntryNames,
    FormField,
    LoadFailed,
    Tag,
    TemplateCard,
    MatButton,
    MatFormField,
    MatInput,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-entry-frame [page]="this" [subtitle]="savedAges()">
      @if (ready()) {
        <section class="card">
          <h2 class="card-title">{{ 'catalog.ageRanges.about' | transloco }}</h2>
          @if (editing()) {
            <div class="editor">
              <app-entry-names [page]="this" />
              <div class="form-grid">
                @for (key of ends; track key) {
                  @let label = names[key] | transloco;
                  <app-form-field
                    [label]="label"
                    [for]="'attr-' + key"
                    [required]="true"
                    [control]="control(key)"
                    [hint]="'catalog.ageRanges.' + key + 'Hint' | transloco"
                  >
                    <div class="months">
                      <button
                        matButton="outlined"
                        type="button"
                        [attr.aria-label]="
                          label + ': ' + ('catalog.ageRanges.yearLess' | transloco)
                        "
                        (click)="shift(key, -12)"
                      >
                        {{ 'catalog.ageRanges.yearLess' | transloco }}
                      </button>
                      <mat-form-field>
                        <input
                          matInput
                          type="number"
                          dir="ltr"
                          min="0"
                          [max]="lastMonth"
                          [id]="'attr-' + key"
                          [formControl]="control(key)"
                          aria-describedby="ages-effect"
                        />
                      </mat-form-field>
                      <button
                        matButton="outlined"
                        type="button"
                        [attr.aria-label]="
                          label + ': ' + ('catalog.ageRanges.yearMore' | transloco)
                        "
                        (click)="shift(key, 12)"
                      >
                        {{ 'catalog.ageRanges.yearMore' | transloco }}
                      </button>
                    </div>
                  </app-form-field>
                }
              </div>
              <div id="ages-effect" role="status">
                @if (typed(); as ages) {
                  @if (move(); as m) {
                    @if (m.error) {
                      <p class="refused" tabindex="-1">
                        <app-sentence
                          [key]="m.error"
                          [params]="m.other ? { overlaps: m.other } : {}"
                        />
                      </p>
                    } @else {
                      <p>
                        {{ 'catalog.ageRanges.newAges' | transloco: { ages: spanText(ages) } }}
                        @if (m.next; as next) {
                          &ngsp;<app-sentence
                            key="catalog.ageRanges.nextFollows"
                            [params]="{ name: (next | localName), age: age(ages.end) }"
                          />
                        }
                      </p>
                    }
                  }
                }
              </div>
            </div>
          } @else if (entry()) {
            @let d = entry()!;
            <dl class="fields">
              <dt>{{ 'definitions.fields.nameAr' | transloco }}</dt>
              <dd lang="ar">
                <bdi>{{ d.nameAr }}</bdi>
              </dd>
              <dt>{{ 'definitions.fields.nameEn' | transloco }}</dt>
              <dd lang="en">
                <bdi>{{ d.nameEn }}</bdi>
              </dd>
              <dt>{{ 'catalog.ageRanges.start' | transloco }}</dt>
              <dd>{{ age(saved()!.start) }}</dd>
              <dt>{{ 'catalog.ageRanges.end' | transloco }}</dt>
              <dd>{{ age(saved()!.end) }}</dd>
            </dl>
          }
        </section>
      }

      @if (entry() && !editing()) {
        <div after class="after">
          @if (links(); as l) {
            <section aria-labelledby="templates">
              <h2 class="card-title" id="templates">
                {{ 'catalog.ageRanges.templates' | transloco }}
              </h2>
              @if (templates().length) {
                <ul class="cards">
                  @for (t of templates(); track t.id) {
                    <li>
                      <app-catalog-template-card
                        [template]="t"
                        [level]="3"
                        [defaultOf]="t.id === l.defaultTemplateId ? 'this range' : null"
                      />
                    </li>
                  }
                </ul>
              } @else {
                <p class="muted">{{ 'catalog.ageRanges.noTemplates' | transloco }}</p>
              }
            </section>
            <section class="card" aria-labelledby="linked">
              <h2 class="card-title" id="linked">{{ 'catalog.ageRanges.linked' | transloco }}</h2>
              @for (k of linkedKinds(); track k.type) {
                <h3>{{ k.labelKey | transloco }} ({{ k.entries.length }})</h3>
                <ul class="linked">
                  @for (e of k.entries; track e.id) {
                    <li>
                      <a [routerLink]="[k.route, e.id]"
                        ><span class="mono" dir="ltr">{{ e.code }}</span
                        >&ngsp;<bdi>{{ e | localName }}</bdi></a
                      >
                      @if (!e.isEffectivelyActive) {
                        <app-tag>{{ 'status.inactive' | transloco }}</app-tag>
                      }
                    </li>
                  }
                </ul>
              } @empty {
                <p class="muted">{{ 'catalog.ageRanges.noneLinked' | transloco }}</p>
              }
            </section>
          } @else {
            <div class="card">
              <app-load-failed (retry)="refresh()" />
            </div>
          }
        </div>
      }
    </app-entry-frame>
  `,
  styles: [
    CARDS_STYLES,
    ENTRY_STYLES,
    `
      .after {
        display: grid;
        gap: 16px;
        margin-block-start: 16px;
      }
      .after .card {
        margin: 0;
      }
      .months {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .months mat-form-field {
        flex: 1 1 6rem;
        inline-size: auto;
      }
      p {
        margin: 0;
      }
      .refused {
        font-weight: 500;
        color: var(--color-danger);
      }
      h3 {
        margin: 12px 0 4px;
        font-size: 14px;
      }
      .linked {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .linked li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
        min-block-size: 40px;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class AgeRangePage extends EntryPage {
  private readonly api = inject(CatalogApi);
  private readonly apis = inject(DefinitionApis);
  private readonly kinds = inject(DefinitionTypes);
  private readonly routes = inject(Router);

  protected readonly ends: readonly End[] = ['startMonths', 'endMonths'];
  protected readonly names: Readonly<Record<End, string>> = {
    startMonths: 'catalog.ageRanges.start',
    endMonths: 'catalog.ageRanges.end',
  };
  protected readonly lastMonth = LAST_MONTH;
  /** Query parameter of the addresses from before each range had a page of its own: the range chosen since. */
  readonly range = input<string>();
  /** Null when they could not be read. Then only the API checks the ages. */
  private readonly ranges = signal<Span[] | null>(null);
  /** Null when it could not be read. */
  protected readonly links = signal<AgeRangeLinks | null>(null);
  private readonly values = toSignal(this.form.valueChanges);

  protected readonly saved = computed((): Ages | null => {
    const attributes = this.entry()?.attributes;
    return attributes
      ? { start: Number(attributes['startMonths']), end: Number(attributes['endMonths']) }
      : null;
  });
  protected readonly savedAges = computed(() => {
    const saved = this.saved();
    return saved ? this.spanText(saved) : undefined;
  });
  /** Null while one of the two is no age. */
  protected readonly typed = computed((): Ages | null => {
    this.values();
    const [start, end] = this.ends.map((key) => this.form.controls.attributes.controls[key]);
    return start?.valid && end?.valid
      ? { start: Number(start.value), end: Number(end.value) }
      : null;
  });
  /** What the ages typed do to the other ranges. An inactive range is on nobody's way. */
  protected readonly move = computed((): Move | null => {
    const after = this.typed();
    if (!after) return null;
    const entry = this.entry();
    const others = (this.ranges() ?? []).filter((r) => r.id !== entry?.id);
    return moveTo(entry && !entry.isActive ? [] : others, this.saved(), after);
  });

  /** The default one first. */
  protected readonly templates = computed(() => {
    const links = this.links();
    const isDefault = ({ id }: { id: string }) => Number(id === links?.defaultTemplateId);
    const entries = links?.kinds.find((k) => k.type === TEMPLATE)?.entries ?? [];
    return [...entries].sort((a, b) => isDefault(b) - isDefault(a));
  });
  protected readonly linkedKinds = computed(() =>
    (this.links()?.kinds ?? [])
      .filter((k) => k.type !== TEMPLATE && k.entries.length)
      .map((k) => {
        const info = this.kinds.find(k.type);
        return {
          ...k,
          route: info?.route ?? `/catalog/${k.segment}`,
          labelKey: info?.labelKey ?? k.type,
        };
      }),
  );

  protected age(months: number): string {
    return ageText(months, this.language.code(), this.t);
  }

  protected spanText({ start, end }: Ages): string {
    return ageSpanText(start, end, this.language.code(), this.t);
  }

  protected shift(key: End, months: number): void {
    const control = this.control(key);
    const value = Number(control.value ?? 0) + months;
    control.setValue(Math.min(Math.max(value, 0), LAST_MONTH));
    control.markAsDirty();
    control.markAsTouched();
  }

  override ngOnInit(): void {
    super.ngOnInit();
    const range = this.range();
    if (range) void this.routes.navigate([this.route(), range], { replaceUrl: true });
  }

  /** The other ranges may have moved since the page was opened. */
  override edit(): void {
    super.edit();
    this.readAround();
  }

  /** An overlap is only shown: the other range may have moved meanwhile, so the API decides. */
  protected override refuses(): boolean {
    const ages = this.typed();
    return !!ages && ages.end <= ages.start;
  }

  protected override readRest(id: string | undefined): Observable<unknown> {
    return forkJoin({
      ranges: listAll(this.apis.for(this.config().type)).pipe(
        map(toSpans),
        catchError(() => of(null)),
      ),
      links: id ? this.api.ageRangeLinks(id).pipe(catchError(() => of(null))) : of(null),
    }).pipe(
      tap(({ ranges, links }) => {
        this.ranges.set(ranges);
        this.links.set(links);
      }),
    );
  }
}
