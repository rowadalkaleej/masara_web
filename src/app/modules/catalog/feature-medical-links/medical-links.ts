import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError, AuthService, EffectiveSettingsService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  DefinitionEntryTabs,
  DefinitionTypes,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  ReviewBadge,
  StatusBadge,
  Tag,
  apiErrorKey,
  focusAfterRemoval,
  inlineApiErrorKey,
  translationChanges,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { Observable, Subscription, catchError, concatMap, from, map, of, tap, toArray } from 'rxjs';
import { CatalogApi, EntryName, LinkedEntry, MedicalLinksPage } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';
import { SessionFormsApi } from '../data-access/session-forms.api';

export const MEDICAL_CATEGORY = 'catalog.medical_category';
export const MEDICAL_DIAGNOSIS = 'catalog.medical_diagnosis';
const SPECIALIZATION = 'catalog.specialization';
const SESSION_FORM = 'catalog.session_form';

/** Why a link was not changed, on the tab it was asked for. */
interface Refusal {
  kind: string;
  entry: EntryName;
  key: string;
  /** The category or diagnosis a session form is linked to already. */
  linkedTo?: EntryName;
}

/** The links of the category or diagnosis whose page is open, one tab per linked kind. */
@Injectable()
export class MedicalLinks implements DefinitionEntryTabs {
  private readonly api = inject(CatalogApi);
  private readonly types = inject(DefinitionTypes);
  private readonly notifications = inject(NotificationService);

  readonly component = MedicalLinksTab;
  readonly changes = signal(0);
  readonly failed = signal(false);
  readonly saving = signal(false);
  readonly refusals = signal<readonly Refusal[]>([]);
  /** Only a diagnosis inherits. */
  readonly inherits = signal(false);

  /** Of the session forms, beside their names. */
  readonly marks = toSignal(inject(SessionFormsApi).marks(), {
    initialValue: new Map<string, string>(),
  });

  private readonly page = signal<MedicalLinksPage | null>(null);
  /** The route of the category or diagnosis under the catalog. */
  private medical = '';
  private reading?: Subscription;

  readonly tabs = computed(() =>
    this.failed()
      ? [{ key: '', labelKey: 'catalog.sections.links' }]
      : (this.page()?.kinds ?? []).map((k) => ({
          key: k.type,
          labelKey:
            k.type === SPECIALIZATION
              ? 'catalog.fields.requiredSpecializations'
              : (this.types.find(k.type)?.labelKey ?? k.type),
          count: k.entries.length,
        })),
  );

  read(type: string, id: string): void {
    this.medical = `${type === MEDICAL_DIAGNOSIS ? 'medical-diagnoses' : 'medical-categories'}/${id}`;
    this.inherits.set(type === MEDICAL_DIAGNOSIS);
    this.page.set(null);
    this.refusals.set([]);
    this.load();
  }

  load(): void {
    this.reading?.unsubscribe();
    this.reading = this.api.medicalLinks(this.medical).subscribe({
      next: (page) => {
        this.failed.set(false);
        this.page.set(page);
      },
      // Links that were read before stay: the error interceptor has told the user.
      error: () => this.failed.set(!this.page()),
    });
  }

  entries(kind: string): readonly LinkedEntry[] {
    return this.page()?.kinds.find((k) => k.type === kind)?.entries ?? [];
  }

  /**
   * One after the other: each is an edit of the same category or diagnosis, so two at once would conflict. Answers
   * with the ids that were not added.
   */
  add(kind: string, entries: readonly EntryName[]): Observable<string[]> {
    return this.change(kind, entries, 'catalog.links.added', (medical, id) =>
      this.api.addMedicalLink(medical, id),
    );
  }

  remove(kind: string, entry: EntryName): Observable<string[]> {
    return this.change(kind, [entry], 'catalog.links.removed', (medical, id) =>
      this.api.removeMedicalLink(medical, id),
    );
  }

  private change(
    kind: string,
    entries: readonly EntryName[],
    successKey: string,
    send: (medical: string, id: string) => Observable<MedicalLinksPage>,
  ): Observable<string[]> {
    const medical = this.medical;
    this.saving.set(true);
    this.refusals.set([]);
    return from(entries).pipe(
      concatMap((entry) =>
        send(medical, entry.id).pipe(
          tap((page) => {
            if (medical === this.medical) this.page.set(page);
          }),
          map(() => null),
          catchError((error: ApiError) => of({ entry, error })),
        ),
      ),
      toArray(),
      map((results) => {
        const failures = results.filter((r) => r !== null);
        this.saving.set(false);
        if (medical === this.medical) {
          this.refusals.set(failures.flatMap(({ entry, error }) => refusal(kind, entry, error)));
          if (failures.length < entries.length) this.changes.update((n) => n + 1);
          // Someone else may have changed the links that are shown.
          if (failures.length) this.load();
        }
        if (!failures.length) this.notifications.success(successKey);
        return failures.map((f) => f.entry.id);
      }),
    );
  }
}

/** Nothing when the error interceptor has already told the user. */
function refusal(kind: string, entry: EntryName, error: ApiError): Refusal[] {
  const key = inlineApiErrorKey(error);
  if (!key) return [];
  const [field] = error.errors ?? [];
  if (error.code === 'validation.failed' && field) {
    // The only form the API lets name no category or diagnosis at all.
    const isSharedDefault = kind === SESSION_FORM && field.code === 'validation.not_allowed';
    return [
      {
        kind,
        entry,
        key: isSharedDefault ? 'catalog.links.sharedDefault' : apiErrorKey(field.code),
      },
    ];
  }
  return [{ kind, entry, key, linkedTo: error.args?.['linkedTo'] as EntryName | undefined }];
}

/** One tab: the linked entries of a kind. The inherited ones are marked, and removed on the category only. */
@Component({
  selector: 'app-medical-links-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    DataTable,
    EmptyState,
    LoadFailed,
    ReviewBadge,
    StatusBadge,
    Tag,
    DefinitionPicker,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (links.failed()) {
      <app-load-failed (retry)="links.load()" />
    } @else {
      <p class="muted">
        {{
          (tab() === specialization ? 'catalog.links.specializationsHint' : 'catalog.links.hint')
            | transloco
        }}
        @if (hasInherited()) {
          {{ 'catalog.links.inheritedHint' | transloco }}
        }
      </p>
      @for (r of refusals(); track r.entry.id) {
        <div class="alert alert-danger refused" role="alert">
          <span>
            <strong
              ><bdi dir="ltr">{{ r.entry.code }}</bdi> ·
              <bdi>{{ r.entry | localName }}</bdi></strong
            >:
            <app-sentence
              [key]="r.key"
              [params]="{ name: r.linkedTo ? (r.linkedTo | localName) : '' }"
            />
          </span>
        </div>
      }
      @if (canManage()) {
        <div class="toolbar">
          <div class="filter grow">
            <span class="filter-label" aria-hidden="true">{{
              'catalog.links.pick' | transloco
            }}</span>
            <app-definition-picker
              [type]="tab()"
              [multiple]="true"
              [exclude]="ids()"
              [limit]="500"
              [ngModel]="chosen()"
              (ngModelChange)="chosen.set($event)"
              [label]="'catalog.links.pick' | transloco"
            />
          </div>
          <button
            matButton="filled"
            type="button"
            class="add"
            [attr.data-after-removal]="chosen().length ? 'add' : null"
            [appWaits]="links.saving()"
            [notNow]="!chosen().length && 'common.nothingChosen'"
            (click)="add()"
          >
            <mat-icon svgIcon="add" /> {{ 'catalog.links.add' | transloco }}
          </button>
        </div>
      }
      <app-data-table
        [name]="nameKey() | transloco"
        [columns]="columns()"
        [items]="entries()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('code') {
              <a [routerLink]="[route(), row.id]" dir="ltr" class="mono">{{ row.code }}</a>
            }
            @case ('name') {
              <span [class.muted]="!row.isEffectivelyActive"
                ><bdi>{{ row | localName }}</bdi></span
              >
              @if (links.marks().get(row.id); as mark) {
                <app-tag class="mark" tone="waiting">{{ mark | transloco }}</app-tag>
              }
            }
            @case ('source') {
              @if (row.isInherited) {
                <app-tag tone="information">{{ 'catalog.links.inherited' | transloco }}</app-tag>
              } @else {
                {{ 'catalog.links.own' | transloco }}
              }
            }
            @case ('review') {
              <app-review-badge [reviewed]="row.isReviewed" />
            }
            @case ('status') {
              @if (row.isActive && !row.isEffectivelyActive) {
                <app-tag>{{ 'definitions.list.parentInactive' | transloco }}</app-tag>
              } @else {
                <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
              }
            }
            @case ('actions') {
              @if (!row.isInherited) {
                <button
                  matIconButton
                  type="button"
                  data-removes
                  [appWaits]="links.saving()"
                  (click)="remove(row)"
                  [attr.aria-label]="('common.remove' | transloco) + ' ' + row.code"
                >
                  <mat-icon svgIcon="delete" />
                </button>
              }
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'catalog.links.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-block-start: 16px;
    }
    p {
      margin: 0 0 16px;
    }
    .mark {
      margin-inline-start: 8px;
    }
  `,
})
export class MedicalLinksTab {
  private readonly auth = inject(AuthService);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly types = inject(DefinitionTypes);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly links = inject(MedicalLinks);

  /** The linked kind: a definition type. */
  readonly tab = input.required<string>();

  protected readonly specialization = SPECIALIZATION;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.specialEducationManage));
  /** The entries picked to be linked. */
  protected readonly chosen = signal<string[]>([]);
  private readonly picker = viewChild(DefinitionPicker);

  /** The name of its tab, for the table in it. */
  protected readonly nameKey = computed(
    () => this.links.tabs().find((t) => t.key === this.tab())?.labelKey ?? 'catalog.sections.links',
  );
  protected readonly entries = computed(() => this.links.entries(this.tab()));
  protected readonly ids = computed(() => this.entries().map((e) => e.id));
  protected readonly hasInherited = computed(() => this.entries().some((e) => e.isInherited));
  protected readonly refusals = computed(() =>
    this.links.refusals().filter((r) => r.kind === this.tab()),
  );
  protected readonly route = computed(() => this.types.get(this.tab()).route);

  protected readonly columns = computed((): DataTableColumn[] => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'code', header: t('definitions.fields.code'), width: '9rem' },
      { field: 'name', header: t('definitions.fields.name') },
      ...(this.links.inherits()
        ? [{ field: 'source', header: t('catalog.links.source'), width: '12rem' }]
        : []),
      ...(this.settings.showReviewBadges()
        ? [{ field: 'review', header: t('definitions.review.label'), width: '9rem' }]
        : []),
      { field: 'status', header: t('definitions.fields.status'), width: '8rem' },
      ...(this.canManage() ? [{ field: 'actions', header: '', width: '4rem' }] : []),
    ];
  });

  constructor() {
    focusAfterRemoval(() => this.entries());
  }

  protected add(): void {
    this.links
      .add(this.tab(), this.picker()!.selected())
      .subscribe((left) => this.chosen.set(left));
  }

  protected remove(entry: LinkedEntry): void {
    this.links.remove(this.tab(), entry).subscribe();
  }
}
