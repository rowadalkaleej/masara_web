import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormRecord } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, LocalNamePipe, localName } from '@shared';
import { CatalogName } from '../data-access/models';
import { RatingRange, SectionDetails, SectionItem } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { diagnosisErrorKey } from '../ui/diagnosis-ui';
import { AddItemsDialog, AddItemsResult } from './add-items-dialog';
import { AnswerForm } from './section-form';
import { SectionItemRow } from './section-item-row';

interface Area {
  area: CatalogName;
  items: SectionItem[];
}

/**
 * The skill items of a section, grouped by skill area. Read only without a form. Whoever may edit the item list adds
 * and removes items here; that is saved at once, apart from the form.
 */
@Component({
  selector: 'app-section-items',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, MatButton, MatIcon, SectionItemRow],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.sections.items.title' | transloco }}</h2>
        @if (section().canEditItems) {
          <button matButton="outlined" type="button" [disabled]="busy()" (click)="add()">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.sections.items.add' | transloco }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (hasRating()) {
        <ul class="scale" [attr.aria-label]="'diagnosis.sections.items.scale' | transloco">
          @for (m of section().ratingMeanings; track m.from) {
            <li>
              <bdi dir="ltr" class="range">{{ range(m) }}</bdi> {{ m | localName }}
            </li>
          }
        </ul>
      }
      @for (a of areas(); track a.area.id) {
        <div class="area">
          <h3>{{ a.area | localName }}</h3>
          @for (item of a.items; track item.id) {
            <app-section-item-row
              class="item"
              [item]="item"
              [meanings]="section().ratingMeanings"
              [form]="answers()?.controls?.[item.id] ?? null"
            >
              @if (section().canEditItems) {
                <button matButton type="button" [disabled]="busy()" (click)="remove(item)">
                  {{ 'diagnosis.sections.items.remove' | transloco }}
                  <span class="cdk-visually-hidden">{{ item | localName }}</span>
                </button>
              }
            </app-section-item-row>
          }
        </div>
      } @empty {
        <p class="muted">{{ 'diagnosis.sections.items.empty' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block-end: 12px;
    }
    .title .card-title {
      margin: 0;
    }
    .scale {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin: 0 0 16px;
      padding: 0;
      list-style: none;
      font-size: 13px;
      color: var(--color-text-secondary);
    }
    .range {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .area + .area {
      margin-block-start: 16px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    h3 {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
  `,
})
export class SectionItems {
  private readonly api = inject(SectionsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);

  readonly section = input.required<SectionDetails>();
  /** Null for a reader. */
  readonly answers = input.required<FormRecord<AnswerForm> | null>();
  /** Shared with the page: only one change can go with a version. */
  readonly busy = model.required<boolean>();
  readonly changed = output<SectionDetails>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly error = signal<string | null>(null);
  protected readonly hasRating = computed(() =>
    this.section().items.some((i) => i.type === 'Rating'),
  );
  /** In the order the skill areas first appear. */
  protected readonly areas = computed<Area[]>(() => {
    const areas = new Map<string, Area>();
    for (const item of this.section().items) {
      const area = areas.get(item.skillArea.id) ?? { area: item.skillArea, items: [] };
      area.items.push(item);
      areas.set(item.skillArea.id, area);
    }
    return [...areas.values()];
  });

  protected range({ from, to }: RatingRange): string {
    return from === to ? `${from}` : `${from}–${to}`;
  }

  protected add(): void {
    this.error.set(null);
    this.dialog
      .open<AddItemsDialog, SectionDetails, AddItemsResult>(AddItemsDialog, {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        data: this.section(),
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated.emit(result.error);
          return;
        }
        this.changed.emit(result.section);
        this.notifications.success('diagnosis.saved');
      });
  }

  protected async remove(item: SectionItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.sections.items.removeTitle',
      messageKey: 'diagnosis.sections.items.removeMessage',
      params: { name: localName(this.language.code(), item.nameAr, item.nameEn) },
      acceptKey: 'diagnosis.sections.items.remove',
      danger: true,
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.removeItem(this.section(), item.id).subscribe({
      next: (section) => {
        this.busy.set(false);
        this.changed.emit(section);
        this.notifications.success('diagnosis.saved');
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code.startsWith('diagnosis.') || e.code === 'common.concurrency_conflict') {
          this.outdated.emit(e);
        } else {
          this.error.set(diagnosisErrorKey(e));
        }
      },
    });
  }
}
