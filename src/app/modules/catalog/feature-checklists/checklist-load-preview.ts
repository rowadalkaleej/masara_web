import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';
import { ChecklistLoadPreview } from '../data-access/checklists.api';
import { TABLE_COLUMNS, noticesOf, problemsOf, rowsOf } from './checklist-file';

/** What a checklist file holds, row by row, with everything that is wrong with it and what is worth knowing. */
@Component({
  selector: 'app-checklist-load-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatCheckbox],
  template: `
    @if (errors().length) {
      <section class="card errors">
        <h2 class="card-title">
          {{ 'catalog.checklists.load.errors' | transloco: { n: errors().length } }}
        </h2>
        <p class="muted">{{ 'catalog.checklists.load.errorsHint' | transloco }}</p>
        <ul tabindex="0" [attr.aria-label]="'catalog.checklists.load.errorList' | transloco">
          @for (e of errors(); track $index) {
            <li>
              @if (e.shown) {
                <button type="button" class="link-button go" (click)="go(e.row!)">
                  {{ 'catalog.checklists.load.row' | transloco: { n: e.row } }}
                </button>
              } @else if (e.row !== null) {
                <strong>{{ 'catalog.checklists.load.row' | transloco: { n: e.row } }}</strong>
              }
              @if (e.columnKey) {
                <strong>{{ e.columnKey | transloco }}</strong>
              }
              <span class="message">{{ e.key | transloco: e.args }}</span>
            </li>
          }
        </ul>
      </section>
    }

    @if (notices().length) {
      <section class="card notices">
        <h2 class="card-title">{{ 'catalog.checklists.load.notices' | transloco }}</h2>
        <p class="muted">{{ 'catalog.checklists.load.noticesHint' | transloco }}</p>
        <ul>
          @for (n of notices(); track $index) {
            <li>
              @if (n.columnKey) {
                <strong>{{ n.columnKey | transloco }}</strong>
              }
              <span class="message">{{ n.key | transloco: n.args }}</span>
              @if (n.rows) {
                <span class="muted"
                  >{{ 'catalog.checklists.load.rows' | transloco }}
                  <bdi dir="ltr">{{ n.rows }}</bdi></span
                >
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (rows().length) {
      <section class="card">
        <div class="head">
          <h2 class="card-title">
            {{ 'catalog.checklists.load.preview' | transloco: { n: rows().length } }}
          </h2>
          @if (hasInvalid()) {
            <mat-checkbox class="only" [checked]="only()" (change)="only.set($event.checked)">{{
              'catalog.checklists.load.onlyErrors' | transloco
            }}</mat-checkbox>
          }
        </div>
        <div class="scroll">
          <table>
            <caption class="cdk-visually-hidden">
              {{
                'catalog.checklists.load.preview' | transloco: { n: rows().length }
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ 'catalog.checklists.load.table.row' | transloco }}</th>
                @for (column of columns; track column) {
                  <th scope="col">
                    {{ 'catalog.checklists.load.table.' + column | transloco }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (r of visible(); track r.row) {
                <tr [class.invalid]="r.invalid" [attr.data-row]="r.row" tabindex="-1">
                  <th scope="row">
                    {{ r.row }}
                    @for (e of r.errors; track $index) {
                      <div class="error">{{ e.key | transloco: e.args }}</div>
                    }
                  </th>
                  @for (c of r.cells; track c.column) {
                    <td [class.wrong]="c.errors.length">
                      @for (t of c.texts; track $index) {
                        <div
                          [attr.lang]="t.lang"
                          [attr.dir]="t.lang ? (t.lang === 'ar' ? 'rtl' : 'ltr') : null"
                          [class.second]="$index > 0"
                        >
                          <bdi [attr.dir]="c.column === 'ageRange' ? 'ltr' : null">{{
                            t.text
                          }}</bdi>
                        </div>
                      } @empty {
                        <span class="muted">{{
                          c.column === 'ageRange' && !c.errors.length
                            ? ('catalog.ageRanges.allAges' | transloco)
                            : '—'
                        }}</span>
                      }
                      @for (e of c.errors; track $index) {
                        <div class="error">{{ e.key | transloco: e.args }}</div>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    ul {
      max-block-size: 20rem;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      padding-block: 8px;
      border-block-start: 1px solid var(--color-border);
    }
    .errors {
      border-color: var(--color-danger);
    }
    p {
      margin: 0 0 12px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .scroll {
      overflow-x: auto;
      border-block-end: 1px solid var(--color-border);
    }
    table {
      inline-size: 100%;
      min-inline-size: 64rem;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px 12px;
      text-align: start;
      vertical-align: top;
    }
    td {
      min-inline-size: 9rem;
    }
    thead th {
      background: var(--color-primary);
      color: #fff;
      font-size: 13px;
      font-weight: 500;
      white-space: nowrap;
    }
    tbody tr {
      border-block-start: 1px solid var(--color-border);
    }
    tbody tr:focus {
      outline: 2px solid var(--color-primary);
      outline-offset: -2px;
    }
    .second {
      font-size: 13px;
      color: var(--color-text-muted);
    }
    .invalid > th,
    .wrong {
      background: var(--color-danger-soft);
    }
    /* A long message does not take the width of the texts beside it. */
    .error {
      max-inline-size: 12rem;
      margin-block-start: 4px;
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
  `,
})
export class ChecklistLoadPreviewView {
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly preview = input.required<ChecklistLoadPreview>();

  protected readonly columns = TABLE_COLUMNS;
  protected readonly errors = computed(() => problemsOf(this.preview()));
  protected readonly notices = computed(() => noticesOf(this.preview()));
  protected readonly rows = computed(() => rowsOf(this.preview(), this.language.code()));
  protected readonly hasInvalid = computed(() => this.rows().some((r) => r.invalid));
  protected readonly only = signal(false);
  protected readonly visible = computed(() =>
    this.only() && this.hasInvalid() ? this.rows().filter((r) => r.invalid) : this.rows(),
  );

  /** Its row is there with the filter on too: it has an error. */
  protected go(row: number): void {
    const target = this.host.nativeElement.querySelector<HTMLElement>(`tr[data-row="${row}"]`);
    target?.scrollIntoView?.({ block: 'center' });
    target?.focus({ preventScroll: true });
  }
}
