import { Injectable, OnDestroy, inject } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslocoService } from '@jsverse/transloco';
import { Subscription, switchMap } from 'rxjs';

/** Paginator labels from the `table.*` translations, refreshed when the language changes. */
@Injectable()
export class DataTablePaginatorIntl extends MatPaginatorIntl implements OnDestroy {
  private readonly transloco = inject(TranslocoService);
  private readonly subscription: Subscription;

  constructor() {
    super();
    this.subscription = this.transloco.langChanges$
      .pipe(switchMap((lang) => this.transloco.selectTranslation(lang)))
      .subscribe(() => this.translate());
  }

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    if (length === 0) return this.transloco.translate('table.rangeEmpty');
    const first = page * pageSize + 1;
    const last = Math.min(length, (page + 1) * pageSize);
    return this.transloco.translate('table.range', { first, last, total: length });
  };

  private translate(): void {
    const t = (key: string) => this.transloco.translate(key);
    this.itemsPerPageLabel = t('table.rowsPerPage');
    this.nextPageLabel = t('table.nextPage');
    this.previousPageLabel = t('table.previousPage');
    this.firstPageLabel = t('table.firstPage');
    this.lastPageLabel = t('table.lastPage');
    this.changes.next();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }
}
