import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe } from '@shared';
import { ChecklistSection } from '../data-access/checklists.api';
import { LocalTextPipe } from '../ui/local-text';

/** The items of a checklist version to read: by section, in the order they are filled in. */
@Component({
  selector: 'app-checklist-sections',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, LocalNamePipe, LocalTextPipe],
  template: `
    @if (sections().length) {
      <div class="scroll">
        <table>
          <caption class="cdk-visually-hidden">
            {{
              'catalog.checklists.items' | transloco
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{{ 'catalog.checklists.item' | transloco }}</th>
              <th scope="col">{{ 'catalog.fields.type' | transloco }}</th>
              <th scope="col">{{ 'catalog.fields.skillArea' | transloco }}</th>
              <th scope="col">{{ 'catalog.checklists.ages' | transloco }}</th>
              <th scope="col">{{ 'catalog.goals.singular' | transloco }}</th>
            </tr>
          </thead>
          @for (section of numbered(); track $index) {
            <tbody>
              <tr>
                <th scope="rowgroup" colspan="6" class="section">
                  {{ section.name | localText }}
                  <span class="count">({{ section.items.length }})</span>
                </th>
              </tr>
              @for (item of section.items; track item.id) {
                <tr class="item">
                  <td class="number">{{ section.start + $index }}</td>
                  <td>
                    @if (linked()) {
                      <a [routerLink]="['/catalog/skill-items', item.id]">{{
                        item.name | localText
                      }}</a>
                    } @else {
                      {{ item.name | localText }}
                    }
                  </td>
                  <td>
                    {{ 'catalog.values.skillItemTypes.' + item.type | transloco }}
                    @if ((item.target ?? null) !== null) {
                      <div class="muted">
                        <bdi>{{ item.target }} {{ item.unit | localText }}</bdi> ·
                        {{ 'catalog.values.directions.' + item.direction | transloco }}
                      </div>
                    }
                  </td>
                  <td>{{ item.skillArea | localName }}</td>
                  <td>
                    @if ((item.ageFromMonths ?? null) !== null) {
                      <bdi dir="ltr">{{ item.ageFromMonths }}–{{ item.ageToMonths }}</bdi>
                    } @else {
                      —
                    }
                  </td>
                  <td>
                    @if (item.goal) {
                      @if (linked() && item.objectiveId) {
                        <a [routerLink]="['/catalog/objectives', item.objectiveId]">{{
                          item.goal | localText
                        }}</a>
                      } @else {
                        {{ item.goal | localText }}
                      }
                      @if (item.strategy; as strategy) {
                        <div class="muted">
                          {{ 'catalog.fields.suggestedStrategy' | transloco }}:
                          {{ strategy | localName }}
                        </div>
                      }
                      @if (item.homeActivity; as activity) {
                        <div class="muted">
                          {{ 'catalog.fields.homeActivity' | transloco }}:
                          {{ activity | localText }}
                        </div>
                      }
                    } @else {
                      —
                    }
                  </td>
                </tr>
              }
            </tbody>
          }
        </table>
      </div>
    } @else {
      <p class="muted">{{ 'catalog.checklists.noItems' | transloco }}</p>
    }
  `,
  styles: `
    .scroll {
      overflow-x: auto;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
    }
    table {
      inline-size: 100%;
      min-inline-size: 48rem;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px 12px;
      text-align: start;
      vertical-align: top;
    }
    thead th {
      background: var(--color-primary);
      color: #fff;
      font-size: 13px;
      font-weight: 500;
      white-space: nowrap;
    }
    .section {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      font-weight: 700;
    }
    .count {
      font-weight: 400;
    }
    .item {
      border-block-start: 1px solid var(--color-border);
    }
    .number {
      font-variant-numeric: tabular-nums;
      color: var(--color-text-muted);
    }
    .muted {
      font-size: 13px;
    }
  `,
})
export class ChecklistSections {
  readonly sections = input.required<readonly ChecklistSection[]>();
  /** Leads to the skill items and objectives. Not for an earlier version: they may read otherwise today. */
  readonly linked = input(false);

  /** With the number of each section's first item in the whole checklist. */
  protected readonly numbered = computed(() => {
    let next = 1;
    return this.sections().map((section) => {
      const start = next;
      next += section.items.length;
      return { ...section, start };
    });
  });
}
