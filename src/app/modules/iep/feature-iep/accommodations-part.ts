import { ChangeDetectionStrategy, Component, computed, input, viewChildren } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, SectionTitle } from '@shared';
import { ACCOMMODATION_TYPES } from '../data-access/accommodation-models';
import { Iep } from '../data-access/models';
import { IEP_STYLES } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { AccommodationItem } from './accommodation-item';
import { AddAccommodationsData, AddAccommodationsDialog } from './add-accommodations-dialog';
import { PartDialog } from './iep-dialog';

/**
 * The accommodations of the IEP by type, and apart from them what was only suggested. Whoever may edit the IEP adds some, and
 * a care team member suggests some.
 */
@Component({
  selector: 'app-accommodations-part',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AccommodationItem, IepNonePipe, MatButton, SectionTitle],
  template: `
    @let i = iep();
    <section class="card accommodations">
      <div class="title">
        <h2
          #heading
          class="card-title"
          tabindex="-1"
          [appSectionTitle]="'iep.accommodations.title' | transloco"
        >
          {{ 'iep.accommodations.title' | transloco }}
        </h2>
        @if (i.canEdit) {
          <button matButton="outlined" type="button" (click)="adding.open({ suggests: false })">
            {{ 'iep.accommodations.add.open' | transloco }}
          </button>
        }
      </div>
      @for (group of groups(); track group.type) {
        <div class="group">
          <h3>{{ 'iep.accommodations.types.' + group.type | transloco }}</h3>
          @for (a of group.items; track a.id) {
            <app-accommodation-item
              [accommodation]="a"
              [canEdit]="i.canEdit"
              (removed)="heading.focus()"
            />
          }
        </div>
      } @empty {
        <p class="muted">{{ 'iep.accommodations.empty' | iepNone | transloco }}</p>
      }
    </section>

    <!-- A Supervisor adds one instead of suggesting it. -->
    @let suggests = i.accommodations.canSuggest && !i.canEdit;
    @if (suggests || i.accommodations.suggested.length) {
      <section class="card suggested">
        <div class="title">
          <h2
            class="card-title"
            [appSectionTitle]="'iep.accommodations.suggestions.title' | transloco"
          >
            {{ 'iep.accommodations.suggestions.title' | transloco }}
          </h2>
          @if (suggests) {
            <button matButton="outlined" type="button" (click)="adding.open({ suggests: true })">
              {{ 'iep.accommodations.suggest.open' | transloco }}
            </button>
          }
        </div>
        <p class="muted">
          {{
            (i.ended ? 'iep.ended.suggestions' : 'iep.accommodations.suggestions.hint') | transloco
          }}
        </p>
        @for (a of i.accommodations.suggested; track a.id) {
          <app-accommodation-item [accommodation]="a" [canEdit]="i.canEdit" [isSuggestion]="true" />
        }
      </section>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      .group + .group {
        margin-block-start: 12px;
        padding-block-start: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      h3 {
        margin: 0;
      }
    `,
  ],
})
export class AccommodationsPart implements HasUnsavedChanges {
  protected readonly adding = new PartDialog<AddAccommodationsDialog, AddAccommodationsData>(
    AddAccommodationsDialog,
  );

  readonly iep = input.required<Iep>();

  private readonly items = viewChildren(AccommodationItem);
  /** Only the types that the IEP has something of. */
  protected readonly groups = computed(() => {
    const { items } = this.iep().accommodations;
    return ACCOMMODATION_TYPES.map((type) => ({
      type,
      items: items.filter((a) => a.type === type),
    })).filter((group) => group.items.length);
  });

  hasUnsavedChanges(): boolean {
    return [this.adding, ...this.items()].some((part) => part.hasUnsavedChanges());
  }
}
