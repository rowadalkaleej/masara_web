import { Injectable, inject, signal } from '@angular/core';
import { CategoryNode } from './models';
import { DiagnosisApi } from './diagnosis.api';

/** The category tree of one visit to a page (frontend.md §4): loaded once with the diagnoses of each category,
 * reloaded after a change. Provided by the page that uses it. */
@Injectable()
export class CategoriesStore {
  private readonly api = inject(DiagnosisApi);
  readonly tree = signal<CategoryNode[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);

  load(): void {
    this.loading.set(true);
    this.api.tree(true, true).subscribe({
      next: (tree) => {
        this.tree.set(tree);
        this.failed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
