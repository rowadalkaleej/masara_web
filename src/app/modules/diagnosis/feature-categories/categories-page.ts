import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, EmptyState, LocalNamePipe, PageHeader, Tag } from '@shared';
import { CategoriesStore } from '../data-access/categories.store';
import { CategoryItem, CategoryNode, MAX_LEVEL } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import { DIALOG, DX_STYLES, diagnosisErrorKey } from '../ui/dx-ui';
import { InUseDialog, usageOf } from '../ui/in-use-dialog';
import { DxStatusChip } from '../ui/status-chip';
import { CategoryDialog, CategoryDialogData } from './category-dialog';
import { MoveDialog, MoveDialogData } from './move-dialog';
import { TreeRow, allNodes, filterTree, findNode, visibleRows } from './tree';

/**
 * The diagnosis category tree (Diagnosis v2 step 1, frontend.md §3.1): three levels, search that keeps the parents
 * of matches, Active / Inactive, add, edit, move, order among siblings and delete (refused while anything is in it,
 * C4). The side panel lists the diagnoses of the selected category.
 */
@Component({
  selector: 'app-dx-categories-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CategoriesStore],
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LocalNamePipe,
    Tag,
    DxStatusChip,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSlideToggle,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.categories.title' | transloco"
      [subtitle]="'diagnosis.categories.subtitle' | transloco"
    >
      <div actions>
        @if (canManage()) {
          <button matButton="filled" type="button" (click)="add(null)">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.categories.add' | transloco }}
          </button>
        }
      </div>
    </app-page-header>

    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'diagnosis.categories.search' | transloco"
        />
      </mat-form-field>
      <mat-slide-toggle [ngModel]="showInactive()" (ngModelChange)="showInactive.set($event)">
        {{ 'diagnosis.categories.showInactive' | transloco }}
      </mat-slide-toggle>
      <button matButton type="button" (click)="expandAll()">
        {{ 'diagnosis.categories.expandAll' | transloco }}
      </button>
      <button matButton type="button" (click)="collapseAll()">
        {{ 'diagnosis.categories.collapseAll' | transloco }}
      </button>
    </div>

    <div class="layout">
      <section class="card flush tree" [attr.aria-busy]="store.loading()">
        @if (rows().length) {
          <div class="dx-wrap">
            <table
              class="dx"
              role="treegrid"
              [attr.aria-label]="'diagnosis.categories.title' | transloco"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'diagnosis.fields.name' | transloco }}</th>
                  <th scope="col" class="num">
                    {{ 'diagnosis.categories.diagnoses' | transloco }}
                  </th>
                  <th scope="col" style="inline-size: 7rem">
                    {{ 'diagnosis.fields.status' | transloco }}
                  </th>
                  <th scope="col" class="actions">
                    <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (r of rows(); track r.node.id) {
                  <tr
                    [class.selected]="r.node.id === selectedId()"
                    [attr.aria-level]="r.node.level"
                    [attr.aria-expanded]="r.hasChildren ? r.expanded : null"
                  >
                    <td>
                      <div class="name" [style.padding-inline-start.px]="r.depth * 24">
                        @if (r.hasChildren) {
                          <button
                            matIconButton
                            type="button"
                            class="toggle"
                            (click)="toggle(r.node.id)"
                            [attr.aria-label]="
                              (r.expanded
                                ? 'diagnosis.categories.collapse'
                                : 'diagnosis.categories.expand'
                              ) | transloco
                            "
                          >
                            <mat-icon
                              [svgIcon]="r.expanded ? 'expand_more' : 'chevron_right'"
                              class="flip"
                            />
                          </button>
                        } @else {
                          <span class="toggle-space"></span>
                        }
                        <button type="button" class="link" (click)="selectedId.set(r.node.id)">
                          <span dir="ltr" class="mono">{{ r.node.code }}</span>
                          <span>{{ r.node | localName }}</span>
                        </button>
                        <app-tag tone="neutral">{{
                          'diagnosis.categories.level' | transloco: { n: r.node.level }
                        }}</app-tag>
                      </div>
                    </td>
                    <td class="num">{{ r.node.diagnosisCount }}</td>
                    <td>
                      <app-dx-status [status]="r.node.isActive ? 'Active' : 'Inactive'" />
                    </td>
                    <td class="actions">
                      @if (canManage()) {
                        <button
                          matIconButton
                          type="button"
                          [disabled]="r.first || busy()"
                          (click)="shift(r, -1)"
                          [attr.aria-label]="'diagnosis.common.moveUp' | transloco"
                          [matTooltip]="'diagnosis.common.moveUp' | transloco"
                        >
                          <mat-icon svgIcon="arrow_upward" />
                        </button>
                        <button
                          matIconButton
                          type="button"
                          [disabled]="r.last || busy()"
                          (click)="shift(r, 1)"
                          [attr.aria-label]="'diagnosis.common.moveDown' | transloco"
                          [matTooltip]="'diagnosis.common.moveDown' | transloco"
                        >
                          <mat-icon svgIcon="arrow_downward" />
                        </button>
                        <button
                          matIconButton
                          type="button"
                          [matMenuTriggerFor]="menu"
                          [attr.aria-label]="'common.actions' | transloco"
                          [matTooltip]="'common.actions' | transloco"
                        >
                          <mat-icon svgIcon="more_vert" />
                        </button>
                        <mat-menu #menu="matMenu">
                          @if (r.node.level < maxLevel) {
                            <button mat-menu-item type="button" (click)="add(r.node)">
                              {{ 'diagnosis.categories.addSub' | transloco }}
                            </button>
                          }
                          <button mat-menu-item type="button" (click)="edit(r.node)">
                            {{ 'diagnosis.common.edit' | transloco }}
                          </button>
                          <button mat-menu-item type="button" (click)="move(r.node)">
                            {{ 'diagnosis.categories.move' | transloco }}…
                          </button>
                          <button
                            mat-menu-item
                            type="button"
                            (click)="setActive(r.node, !r.node.isActive)"
                          >
                            {{
                              (r.node.isActive
                                ? 'diagnosis.common.deactivate'
                                : 'diagnosis.common.activate'
                              ) | transloco
                            }}
                          </button>
                          <button
                            mat-menu-item
                            type="button"
                            class="danger"
                            (click)="remove(r.node)"
                          >
                            {{ 'common.remove' | transloco }}
                          </button>
                        </mat-menu>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else if (!store.loading()) {
          <app-empty-state
            [title]="
              (store.tree().length ? 'diagnosis.categories.noMatch' : 'diagnosis.categories.empty')
                | transloco
            "
          />
        }
      </section>

      <aside class="card side" [attr.aria-label]="'diagnosis.categories.panel' | transloco">
        @if (selected(); as s) {
          <h2 class="card-title">{{ s | localName }}</h2>
          <p class="muted">
            {{ 'diagnosis.categories.panelCount' | transloco: { n: s.diagnoses.length } }}
          </p>
          <ul class="dx-list">
            @for (d of s.diagnoses; track d.id) {
              <li>
                <a [routerLink]="['/diagnosis/diagnoses', d.id]">
                  <span dir="ltr" class="mono">{{ d.code }}</span> {{ d | localName }}
                </a>
                <app-dx-status [status]="d.status" />
              </li>
            } @empty {
              <li class="muted">{{ 'diagnosis.categories.noDiagnoses' | transloco }}</li>
            }
          </ul>
          <a matButton routerLink="/diagnosis/diagnoses" [queryParams]="{ categoryId: s.id }">
            {{ 'diagnosis.categories.openList' | transloco }}
          </a>
        } @else {
          <p class="muted">{{ 'diagnosis.categories.pick' | transloco }}</p>
        }
      </aside>
    </div>
  `,
  styles: [
    DX_STYLES,
    `
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(16rem, 1fr);
        gap: 16px;
        align-items: start;
      }
      @media (max-width: 900px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }
      .name {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .toggle-space {
        inline-size: 40px;
      }
      .link {
        display: inline-flex;
        gap: 8px;
        align-items: baseline;
        border: 0;
        background: none;
        padding: 4px;
        font: inherit;
        color: inherit;
        cursor: pointer;
        text-align: start;
      }
      .link:hover span:last-child {
        text-decoration: underline;
      }
      tr.selected td {
        background: var(--color-gold-soft, #fff7e0);
      }
      :host-context([dir='rtl']) .flip {
        transform: scaleX(-1);
      }
      .danger {
        color: var(--color-danger);
      }
      .muted {
        color: var(--color-text-muted);
      }
      .dx-list {
        list-style: none;
        padding: 0;
        margin: 0 0 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .dx-list li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
    `,
  ],
})
export class CategoriesPage {
  protected readonly store = inject(CategoriesStore);
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  protected readonly maxLevel = MAX_LEVEL;
  protected readonly search = signal('');
  protected readonly showInactive = signal(true);
  protected readonly expanded = signal<Set<string>>(new Set());
  protected readonly selectedId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));

  private readonly filtered = computed(() =>
    filterTree(this.store.tree(), this.search(), this.showInactive()),
  );
  /** While searching every remaining node is open, so matches are visible. */
  protected readonly rows = computed(() =>
    visibleRows(
      this.filtered(),
      this.search().trim() ? new Set(allNodes(this.filtered()).map((n) => n.id)) : this.expanded(),
    ),
  );
  protected readonly selected = computed(() => findNode(this.store.tree(), this.selectedId()));

  constructor() {
    this.store.load();
  }

  protected toggle(id: string): void {
    this.expanded.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected collapseAll(): void {
    this.expanded.set(new Set());
  }

  protected expandAll(): void {
    this.expanded.set(new Set(allNodes(this.store.tree()).map((n) => n.id)));
  }

  private fail(e: ApiError): void {
    this.busy.set(false);
    const key = diagnosisErrorKey(e);
    if (key) this.notifications.error(key);
  }

  private readonly done = {
    next: () => {
      this.busy.set(false);
      this.notifications.success('diagnosis.saved');
      this.store.load();
    },
    error: (e: ApiError) => this.fail(e),
  };

  protected add(parent: CategoryNode | null): void {
    const data: CategoryDialogData = {
      item: null,
      parentId: parent?.id ?? null,
      parentName: parent ? `${parent.code} · ${parent.nameAr} / ${parent.nameEn}` : null,
    };
    this.dialog
      .open(CategoryDialog, { ...DIALOG, data })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        if (parent) this.expanded.update((s) => new Set(s).add(parent.id));
        this.done.next();
      });
  }

  /** The node lacks the descriptions and the version: read the category first. */
  private withItem(node: CategoryNode, then: (item: CategoryItem) => void): void {
    this.api.category(node.id).subscribe({ next: then, error: (e: ApiError) => this.fail(e) });
  }

  protected edit(node: CategoryNode): void {
    this.withItem(node, (item) => {
      const parent = findNode(this.store.tree(), item.parentId);
      const data: CategoryDialogData = {
        item,
        parentId: item.parentId,
        parentName: parent ? `${parent.code} · ${parent.nameAr} / ${parent.nameEn}` : null,
      };
      this.dialog
        .open(CategoryDialog, { ...DIALOG, data })
        .afterClosed()
        .subscribe((saved) => saved && this.done.next());
    });
  }

  protected move(node: CategoryNode): void {
    this.withItem(node, (item) => {
      const data: MoveDialogData = { item, node, tree: this.store.tree() };
      this.dialog
        .open(MoveDialog, { ...DIALOG, data })
        .afterClosed()
        .subscribe((saved) => saved && this.done.next());
    });
  }

  protected shift(r: TreeRow, delta: number): void {
    const parent = findNode(this.store.tree(), r.node.parentId);
    const siblings = [...(parent ? parent.children : this.store.tree())]
      .sort((a, b) => a.sequence - b.sequence)
      .map((n) => n.id);
    const i = siblings.indexOf(r.node.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    this.busy.set(true);
    this.api.orderCategories(r.node.parentId, siblings).subscribe(this.done);
  }

  protected setActive(node: CategoryNode, active: boolean): void {
    this.busy.set(true);
    this.api.setCategoryStatus(node.id, active).subscribe(this.done);
  }

  protected async remove(node: CategoryNode): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.categories.deleteTitle',
      messageKey: 'diagnosis.common.deleteMessage',
      danger: true,
    });
    if (!ok) return;
    this.api.deleteCategory(node.id).subscribe({
      next: () => {
        if (this.selectedId() === node.id) this.selectedId.set(null);
        this.done.next();
      },
      error: (e: ApiError) => {
        const usage = usageOf(e);
        if (e.status === 409 && usage.length) {
          this.dialog.open(InUseDialog, {
            ...DIALOG,
            data: { subject: 'category', name: `${node.nameAr} / ${node.nameEn}`, usage },
          });
        } else {
          this.fail(e);
        }
      },
    });
  }
}
