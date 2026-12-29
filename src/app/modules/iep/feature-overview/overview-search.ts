import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded, localName } from '@shared';
import { OverviewFound } from '../data-access/overview-models';
import { OverviewApi } from '../data-access/overview.api';
import { IepCountPipe } from '../ui/count-text';
import { OverviewRowItem } from './overview-row';

/** Finds any special education student in the branches of the caller. What it finds opens in place, as a row does. */
@Component({
  selector: 'app-overview-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IepCountPipe, LoadFailed, MatButton, OverviewRowItem, TranslocoPipe],
  template: `
    <form class="card" role="search" (ngSubmit)="search()">
      <label for="overview-search">{{ 'iep.overview.search.label' | transloco }}</label>
      <div class="field">
        <input
          id="overview-search"
          name="q"
          type="search"
          autocomplete="off"
          maxlength="200"
          [(ngModel)]="typed"
          [placeholder]="'iep.overview.search.hint' | transloco"
          (ngModelChange)="typedNow($event)"
        />
        <button matButton="outlined" type="submit">{{ 'common.search' | transloco }}</button>
      </div>
      <div role="status">
        @if (asked()) {
          @if (found.value(); as f) {
            <p class="muted">
              @if (f.hasMore) {
                {{ f.items.length | iepCount: 'iep.overview.search.more' }}
              } @else if (f.items.length) {
                {{ f.items.length | iepCount: 'iep.overview.search.found' }}
              } @else {
                {{ 'iep.overview.search.none' | transloco }}
              }
            </p>
          } @else if (found.loading()) {
            <p class="muted">{{ 'common.loading' | transloco }}</p>
          }
        }
      </div>
      @if (asked()) {
        @for (f of found.value()?.items; track f.student.id) {
          <app-overview-row [student]="f.student" [branchId]="f.branchId" [note]="elsewhere(f)" />
        }
        @if (found.failed()) {
          <app-load-failed (retry)="found.reload()" />
        }
      }
    </form>
  `,
  styles: `
    label {
      display: block;
      margin-block-end: 8px;
      font-size: 16px;
      font-weight: 500;
    }
    .field {
      display: flex;
      gap: 8px;
    }
    input {
      flex: 1;
      min-inline-size: 0;
      block-size: 40px;
      padding-inline: 12px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: 16px;
    }
    p {
      margin: 12px 0 0;
    }
    app-overview-row + app-overview-row {
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class OverviewSearch {
  private readonly api = inject(OverviewApi);
  private readonly language = inject(LanguageService);

  /** The branch that is shown: the others are named. */
  readonly branchId = input.required<string>();

  protected typed = '';
  /** What is looked for; empty for nothing. */
  protected readonly asked = signal('');
  protected readonly found = new Loaded(
    () => (this.asked() ? this.api.search(this.asked()) : null),
    undefined,
    true,
  );

  protected search(): void {
    const text = this.typed.trim();
    // What was found stays while the same is looked for again.
    if (text !== this.asked()) this.found.value.set(null);
    this.asked.set(text);
    this.found.reload();
  }

  /** An emptied box takes its answers along. */
  protected typedNow(text: string): void {
    if (!text.trim()) this.asked.set('');
  }

  protected elsewhere(f: OverviewFound): string | null {
    return f.branchId === this.branchId()
      ? null
      : localName(this.language.code(), f.branchNameAr, f.branchNameEn);
  }
}
