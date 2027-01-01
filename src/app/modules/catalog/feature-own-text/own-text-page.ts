import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  DataTable,
  DataTableColumn,
  EmptyState,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  WaitsDirective,
  focusAfterRemoval,
  inlineApiErrorKey,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { catchError, combineLatest, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { CatalogApi, OwnTextItem, OwnTextPageResponse } from '../data-access/catalog.api';
import { OwnTextDialog, OwnTextDialogData } from './own-text-dialog';
import { OwnTextWording, canJoinAsIs } from './own-text-wording';
import { CATALOG_ABOVE } from '../ui/pages-above';

/**
 * The own text waiting for a decision: objectives a care team member wrote and a Supervisor approved on an IEP. The
 * Head Supervisor adds each to the catalog, as it is or edited, or keeps it on its IEP only. The text stays in use on
 * its IEP whatever is decided.
 */
@Component({
  selector: 'app-own-text-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    OwnTextWording,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'catalog.ownText.title' | transloco"
      [subtitle]="'catalog.ownText.subtitle' | transloco"
      [above]="above"
    />
    <div class="alert alert-info">{{ 'catalog.ownText.note' | transloco }}</div>
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      @if (result().totalCount; as n) {
        <p class="waiting">{{ 'catalog.ownText.waiting' | transloco: { n } }}</p>
      }
      <app-data-table
        [name]="'catalog.ownText.title' | transloco"
        [columns]="columns()"
        [items]="result().items"
        [totalCount]="result().totalCount"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="loading()"
        (pageChange)="turnTo($event)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('wording') {
              <app-own-text-wording class="cell" [wording]="row.wording" />
            }
            @case ('skillItem') {
              <a [routerLink]="['/catalog/skill-items', row.skillItem.id]"
                ><bdi>{{ row.skillItem | localName }}</bdi></a
              >
              <div class="muted">
                <bdi>{{ row.skillItem.domain | localName }}</bdi> ›
                <bdi>{{ row.skillItem.skillArea | localName }}</bdi>
              </div>
            }
            @case ('approvedAt') {
              <bdi dir="ltr">{{ row.approvedAt | appDate }}</bdi>
            }
            @case ('decision') {
              <div class="cell decisions">
                <button
                  matButton="filled"
                  type="button"
                  data-removes
                  data-decision="addAsIs"
                  [disabled]="!canJoinAsIs(row.wording)"
                  [appWaits]="waits()"
                  [attr.aria-describedby]="canJoinAsIs(row.wording) ? null : row.id + '-reason'"
                  (click)="add(row, false)"
                >
                  {{ 'catalog.ownText.addAsIs' | transloco }}
                </button>
                @if (!canJoinAsIs(row.wording)) {
                  <span class="muted reason" [id]="row.id + '-reason'">{{
                    'catalog.ownText.needsEditing' | transloco
                  }}</span>
                }
                <button
                  matButton="outlined"
                  type="button"
                  data-removes
                  data-decision="editAndAdd"
                  [appWaits]="waits()"
                  (click)="add(row, true)"
                >
                  {{ 'catalog.ownText.editAndAdd' | transloco }}
                </button>
                <button
                  matButton
                  type="button"
                  data-removes
                  data-decision="keep"
                  [appWaits]="waits()"
                  (click)="keep(row)"
                >
                  {{ 'catalog.ownText.keep' | transloco }}
                </button>
              </div>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'catalog.ownText.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    .waiting {
      margin: 0 0 12px;
      font-weight: 600;
    }
    .cell {
      padding-block: 12px;
    }
    .decisions {
      display: grid;
      gap: 8px;
    }
    .reason {
      font-size: 12px;
    }
  `,
})
export class OwnTextPage implements HasUnsavedChanges {
  private readonly api = inject(CatalogApi);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);
  private readonly translations = translationChanges();

  /** Query parameters: the list keeps its place in the address. */
  readonly page = input(1, { transform: (page: string | undefined) => atLeastOne(page, 1) });
  readonly pageSize = input(PAGE_SIZE, {
    transform: (size: string | undefined) => atLeastOne(size, PAGE_SIZE),
  });
  protected readonly above = [CATALOG_ABOVE];

  protected readonly canJoinAsIs = canJoinAsIs;
  protected readonly paging = computed((): PageQuery => ({
    page: this.page(),
    pageSize: this.pageSize(),
  }));
  /** The form in which a text is being added. */
  private form?: MatDialogRef<OwnTextDialog, boolean>;
  protected readonly reload = signal(0);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly saving = signal(false);
  protected readonly waits = computed(() => this.saving() || this.loading());

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'wording', header: t('catalog.ownText.wording') },
      { field: 'skillItem', header: t('catalog.skillItems.singular'), width: '14rem' },
      { field: 'approvedAt', header: t('catalog.ownText.approvedAt'), width: '9rem' },
      { field: 'decision', header: t('catalog.ownText.decision'), width: '14rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([toObservable(this.paging), toObservable(this.reload)]).pipe(
      switchMap(([{ page, pageSize }]) => {
        this.loading.set(true);
        return this.api.ownText(page, pageSize).pipe(
          tap(({ items, totalCount }) => {
            this.loading.set(false);
            this.failed.set(false);
            // The last text of the last page was decided: show the page before it.
            if (!items.length && page > 1) {
              this.turnTo({ page: Math.max(1, Math.ceil(totalCount / pageSize)), pageSize }, true);
            }
          }),
          catchError(() => {
            this.loading.set(false);
            this.failed.set(true);
            return of(NONE);
          }),
        );
      }),
    ),
    { initialValue: NONE },
  );

  constructor() {
    focusAfterRemoval(() => this.result());
    inject(DestroyRef).onDestroy(() => this.form?.close());
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.form?.componentInstance?.hasUnsavedChanges() ?? false;
  }

  protected turnTo({ page, pageSize }: PageQuery, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.activated,
      queryParams: {
        page: page > 1 ? page : null,
        pageSize: pageSize === PAGE_SIZE ? null : pageSize,
      },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  protected async add(item: OwnTextItem, edit: boolean): Promise<void> {
    this.form = this.dialog.open<OwnTextDialog, OwnTextDialogData, boolean>(OwnTextDialog, {
      width: '48rem',
      maxWidth: 'calc(100vw - 32px)',
      // The guard of the page asks first when something was changed in it.
      closeOnNavigation: false,
      data: { item, edit },
    });
    const done = await firstValueFrom(this.form.afterClosed());
    this.form = undefined;
    if (done) {
      this.reload.update((n) => n + 1);
    }
  }

  protected async keep(item: OwnTextItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'catalog.ownText.keep',
      messageKey: 'catalog.ownText.keepMessage',
    });
    if (!ok) return;
    this.saving.set(true);
    this.api.decideOwnText(item.id, { decision: 'KeepOnIepOnly' }).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success('catalog.ownText.kept');
        this.reload.update((n) => n + 1);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        const key = inlineApiErrorKey(error);
        if (key) this.notifications.error(key, error.args);
        // Most likely someone else decided first.
        this.reload.update((n) => n + 1);
      },
    });
  }
}

const PAGE_SIZE = 20;
const NONE: OwnTextPageResponse = { items: [], page: 1, pageSize: PAGE_SIZE, totalCount: 0 };

function atLeastOne(text: string | undefined, otherwise: number): number {
  const value = Number(text);
  return Number.isInteger(value) && value > 0 ? value : otherwise;
}
