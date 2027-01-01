import { CdkDrag, CdkDragHandle, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  DefinitionApis,
  LocalNamePipe,
  focusAfterRemoval,
  WaitsDirective,
  MenuFocusDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { forkJoin } from 'rxjs';
import { LocalTextPipe } from '../ui/local-text';
import {
  Draft,
  ItemDraft,
  MAX_ITEMS,
  Problem,
  SectionDraft,
  TextDraft,
  changeItem,
  changeSection,
  fromSkillItem,
  insertItems,
  itemCount,
  moveItem,
  moveSection,
  newItem,
  newSection,
  placeItem,
  removeItem,
} from './checklist-draft';
import { ChecklistItemForm, ITEM_FIELDS } from './checklist-item-form';

const NONE: readonly Problem[] = [];

/**
 * The items of a checklist by section, in order. A checklist can have hundreds of items, so each is one light row,
 * and only the one that is open has fields.
 */
@Component({
  selector: 'app-checklist-items-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    CdkDropListGroup,
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    LocalTextPipe,
    DefinitionPicker,
    ChecklistItemForm,
    MatButton,
    MatIconButton,
    MatFormField,
    MatIcon,
    MatInput,
    MatMenu,
    MatMenuContent,
    MatMenuItem,
    MatMenuTrigger,
    MenuFocusDirective,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  host: { '(keydown.enter)': 'keepOpen($event)' },
  template: `
    <div class="head">
      <h2 class="card-title">{{ 'catalog.checklists.items' | transloco }} ({{ count() }})</h2>
      @if (draft().length) {
        <button matButton type="button" class="toggle-all" (click)="toggleAll()">
          <mat-icon [svgIcon]="allCollapsed() ? 'unfold_more' : 'unfold_less'" />
          {{
            (allCollapsed() ? 'catalog.checklists.expandAll' : 'catalog.checklists.collapseAll')
              | transloco
          }}
        </button>
      }
    </div>
    @if (full()) {
      <div class="alert alert-info">{{ 'catalog.checklists.full' | transloco }}</div>
    }

    <div cdkDropListGroup>
      @for (section of numbered(); track section.key; let i = $index; let last = $last) {
        @let name = (section.name | localText) || ('catalog.checklists.unnamedSection' | transloco);
        @let shown = !collapsed().has(section.key);
        <section class="section" [attr.data-key]="section.key">
          <div class="section-head">
            <button
              matIconButton
              type="button"
              class="toggle"
              [attr.aria-expanded]="shown"
              [attr.aria-label]="('catalog.checklists.showItems' | transloco) + ' · ' + name"
              (click)="toggle(section.key)"
            >
              <mat-icon [svgIcon]="shown ? 'keyboard_arrow_up' : 'keyboard_arrow_down'" />
            </button>
            <h3>
              <bdi>{{ name }}</bdi>
            </h3>
            <span class="muted">({{ section.items.length }})</span>
            <span class="grow"></span>
            <button
              matIconButton
              type="button"
              [attr.aria-expanded]="opened() === section.key"
              [attr.aria-label]="('catalog.checklists.renameSection' | transloco) + ' · ' + name"
              (click)="open(opened() === section.key ? null : section.key)"
            >
              <mat-icon svgIcon="edit" />
            </button>
            <button
              matIconButton
              type="button"
              [disabled]="i === 0"
              [attr.aria-label]="('definitions.order.up' | transloco) + ' · ' + name"
              class="section-up"
              (click)="shiftSection(section.key, i, -1)"
            >
              <mat-icon svgIcon="arrow_upward" />
            </button>
            <button
              matIconButton
              type="button"
              [disabled]="last"
              [attr.aria-label]="('definitions.order.down' | transloco) + ' · ' + name"
              class="section-down"
              (click)="shiftSection(section.key, i, 1)"
            >
              <mat-icon svgIcon="arrow_downward" />
            </button>
            <button
              matIconButton
              type="button"
              data-removes="sections"
              [attr.aria-label]="('common.remove' | transloco) + ' · ' + name"
              (click)="removeSection(section, name)"
            >
              <mat-icon svgIcon="delete" />
            </button>
          </div>
          @if (opened() === section.key) {
            <div class="names">
              @for (lang of langs; track lang) {
                <mat-form-field>
                  <input
                    matInput
                    autocomplete="off"
                    [id]="'section-' + i + '-' + lang"
                    [value]="section.name[lang]"
                    [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                    [attr.lang]="lang"
                    [placeholder]="'definitions.lang.' + lang | transloco"
                    [attr.aria-label]="
                      ('catalog.checklists.sectionName' | transloco) +
                      ' · ' +
                      ('definitions.lang.' + lang | transloco)
                    "
                    (input)="rename(section, lang, $any($event.target).value)"
                  />
                </mat-form-field>
              }
            </div>
          }
          @if (problemsOf(section.key).length) {
            <ul class="problems">
              @for (p of problemsOf(section.key); track $index) {
                <li><app-sentence [key]="p.code" [params]="p.args" /></li>
              }
            </ul>
          }

          @if (shown) {
            <ol
              cdkDropList
              [attr.aria-label]="name"
              (cdkDropListDropped)="
                draft.set(placeItem(draft(), $event.item.data, section.key, $event.currentIndex))
              "
            >
              @for (
                item of section.items;
                track item.key;
                let j = $index;
                let first = $first;
                let end = $last
              ) {
                @let open = opened() === item.key;
                @let found = problemsOf(item.key);
                @let title = (item.name | localText) || ('catalog.checklists.newItem' | transloco);
                <li
                  class="item"
                  cdkDrag
                  [cdkDragData]="item.key"
                  [cdkDragDisabled]="open"
                  [attr.data-key]="item.key"
                  [class.open]="open"
                  [class.invalid]="found.length"
                >
                  <div class="row">
                    <mat-icon cdkDragHandle svgIcon="drag_indicator" class="handle" />
                    <span class="number">{{ section.start + j }}</span>
                    <button
                      type="button"
                      class="item-name link-button"
                      [attr.aria-expanded]="open"
                      (click)="this.open(open ? null : item.key)"
                    >
                      <span class="title"
                        ><bdi>{{ title }}</bdi></span
                      >
                    </button>
                    <span class="meta muted">
                      {{ 'catalog.values.skillItemTypes.' + item.type | transloco }}
                      @if (item.skillArea; as area) {
                        · <bdi>{{ area | localName }}</bdi>&ngsp;
                      }
                      @if (item.ageFromMonths !== null && item.ageToMonths !== null) {
                        · <bdi dir="ltr">{{ item.ageFromMonths }}–{{ item.ageToMonths }}</bdi>
                      }
                    </span>
                    <button
                      matIconButton
                      type="button"
                      class="item-menu"
                      [attr.data-removes]="section.key"
                      [matMenuTriggerFor]="menu"
                      [matMenuTriggerData]="{
                        key: item.key,
                        first: i === 0 && first,
                        last: last && end,
                      }"
                      [attr.aria-label]="('common.actions' | transloco) + ' · ' + title"
                    >
                      <mat-icon svgIcon="more_vert" />
                    </button>
                  </div>
                  @if (unplaced(found, open).length) {
                    <ul class="problems">
                      @for (p of unplaced(found, open); track $index) {
                        <li>
                          @if (labels[p.field]; as label) {
                            {{ label | transloco }}:
                          }
                          <app-sentence [key]="p.code" [params]="p.args" />
                        </li>
                      }
                    </ul>
                  }
                  @if (open) {
                    <app-checklist-item-form
                      [item]="item"
                      [sections]="draft()"
                      [sectionKey]="section.key"
                      [problems]="found"
                      (changed)="draft.set(changeItem(draft(), item.key, $event))"
                      (moved)="moveTo(item.key, $event)"
                    />
                  }
                </li>
              }
            </ol>
            @if (!full()) {
              <button
                matButton
                type="button"
                class="add-item"
                data-after-removal="add"
                [attr.data-removal-list]="section.key"
                (click)="addItem(section.key)"
              >
                <mat-icon svgIcon="add" /> {{ 'catalog.checklists.addItem' | transloco }}
              </button>
              <button
                matButton
                type="button"
                class="add-existing"
                [attr.aria-expanded]="adding() === section.key"
                (click)="offerExisting(section.key)"
              >
                <mat-icon svgIcon="playlist_add" />
                {{ 'catalog.checklists.addExisting' | transloco }}
              </button>
              @if (adding() === section.key) {
                <div class="existing">
                  @if (offered(); as attributes) {
                    <label for="existing-items">{{
                      'catalog.checklists.pickExisting' | transloco
                    }}</label>
                    <app-definition-picker
                      inputId="existing-items"
                      type="catalog.skill_item"
                      [formControl]="existing"
                      [multiple]="true"
                      [attributes]="attributes"
                      [exclude]="onChecklist()"
                      [limit]="100"
                      [label]="'catalog.checklists.pickExisting' | transloco"
                    />
                    @if (failed()) {
                      <p class="problems" role="alert">{{ 'common.loadFailed' | transloco }}</p>
                    }
                    <button
                      matButton="outlined"
                      type="button"
                      class="put-existing"
                      [appWaits]="reading()"
                      (click)="putExisting(section.key)"
                    >
                      {{ 'catalog.checklists.putExisting' | transloco }}
                    </button>
                  } @else {
                    <p>{{ 'catalog.checklists.disciplineFirst' | transloco }}</p>
                  }
                </div>
              }
            }
          }
        </section>
      } @empty {
        <p class="muted">{{ 'catalog.checklists.startHint' | transloco }}</p>
      }
    </div>
    <button
      matButton="outlined"
      type="button"
      class="add-section"
      data-after-removal="add"
      data-removal-list="sections"
      (click)="addSection()"
    >
      <mat-icon svgIcon="add" /> {{ 'catalog.checklists.addSection' | transloco }}
    </button>

    <mat-menu #menu="matMenu">
      <ng-template matMenuContent let-key="key" let-first="first" let-last="last">
        <button mat-menu-item type="button" [disabled]="first" (click)="move(key, -1)">
          <mat-icon svgIcon="arrow_upward" />{{ 'definitions.order.up' | transloco }}
        </button>
        <button mat-menu-item type="button" [disabled]="last" (click)="move(key, 1)">
          <mat-icon svgIcon="arrow_downward" />{{ 'definitions.order.down' | transloco }}
        </button>
        <button mat-menu-item type="button" (click)="draft.set(removeItem(draft(), key))">
          <mat-icon svgIcon="delete" />{{ 'common.remove' | transloco }}
        </button>
      </ng-template>
    </mat-menu>
  `,
  styles: `
    .head,
    .section-head,
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .head {
      justify-content: space-between;
    }
    .grow {
      flex: 1;
    }
    .section {
      margin-block-end: 16px;
      border-block-start: 1px solid var(--color-border-strong);
    }
    .section-head {
      padding-inline: 4px;
      background: var(--color-primary-soft);
    }
    h3 {
      margin: 0;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
    }
    .names,
    .existing {
      display: grid;
      gap: 12px;
      padding: 12px;
    }
    .names {
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    }
    .existing {
      justify-items: start;
    }
    .existing app-definition-picker {
      inline-size: 100%;
    }
    ol {
      min-block-size: 24px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      background: var(--color-surface);
      border-block-end: 1px solid var(--color-border);
    }
    /* A closed row that is out of sight costs nothing to lay out. */
    .item:not(.open) {
      content-visibility: auto;
      contain-intrinsic-block-size: auto 49px;
    }
    .open {
      box-shadow: inset 0 0 0 2px var(--color-primary);
    }
    .invalid {
      background: var(--color-danger-soft);
    }
    .handle {
      flex: none;
      cursor: grab;
      color: var(--color-text-muted);
    }
    .open .handle {
      visibility: hidden;
    }
    .number {
      min-inline-size: 2rem;
      font-variant-numeric: tabular-nums;
    }
    .item-name {
      flex: 1;
      padding-block: 8px;
      text-align: start;
    }
    .meta {
      font-size: 13px;
    }
    .problems {
      margin: 0;
      padding-block: 4px 8px;
      padding-inline: 32px 12px;
      font-size: 13px;
      color: var(--color-danger);
    }
    @media (max-width: 768px) {
      .meta {
        display: none;
      }
    }
  `,
})
export class ChecklistItemsEditor {
  private readonly apis = inject(DefinitionApis);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly draft = model.required<Draft>();
  readonly problems = input.required<readonly Problem[]>();
  /** Existing skill items are offered of this discipline only. */
  readonly discipline = input.required<string | null>();

  /** The key of the one item or section whose fields are shown. */
  protected readonly opened = signal<number | null>(null);
  protected readonly collapsed = signal<ReadonlySet<number>>(new Set());
  /** The section existing skill items are chosen for. */
  protected readonly adding = signal<number | null>(null);
  protected readonly existing = new FormControl<string[]>([], { nonNullable: true });
  protected readonly reading = signal(false);
  protected readonly failed = signal(false);
  private readonly itemForm = viewChild(ChecklistItemForm);

  protected readonly langs = ['ar', 'en'] as const;
  protected readonly labels: Readonly<Record<string, string>> = ITEM_FIELDS;
  protected readonly changeItem = changeItem;
  protected readonly placeItem = placeItem;
  protected readonly removeItem = removeItem;

  protected readonly count = computed(() => itemCount(this.draft()));
  protected readonly full = computed(() => this.count() >= MAX_ITEMS);
  protected readonly allCollapsed = computed(() =>
    this.draft().every((section) => this.collapsed().has(section.key)),
  );
  /** With the number of each section's first item in the whole checklist. */
  protected readonly numbered = computed(() => {
    let next = 1;
    return this.draft().map((section) => {
      const start = next;
      next += section.items.length;
      return { ...section, start };
    });
  });
  protected readonly offered = computed(() => {
    const discipline = this.discipline();
    return discipline ? { discipline } : null;
  });
  protected readonly onChecklist = computed(() =>
    this.draft().flatMap((section) => section.items.flatMap((item) => item.id ?? [])),
  );
  private readonly byKey = computed(() => {
    const byKey = new Map<number, Problem[]>();
    for (const problem of this.problems()) {
      byKey.set(problem.key, [...(byKey.get(problem.key) ?? []), problem]);
    }
    return byKey;
  });

  constructor() {
    focusAfterRemoval(this.draft);
  }

  /** Opens the item or section a problem is about, at the field at fault. */
  show(problem: Problem): void {
    const section = this.draft().find(
      (s) => s.key === problem.key || s.items.some((item) => item.key === problem.key),
    );
    if (!section) return;
    if (section.key !== problem.key) this.expand(section.key);
    const isOpen = this.opened() === problem.key;
    this.open(problem.key);
    afterNextRender(
      () => {
        this.host.nativeElement
          .querySelector(`[data-key="${problem.key}"]`)
          ?.scrollIntoView?.({ block: 'nearest' });
        if (isOpen) this.itemForm()?.focus(problem.field);
      },
      { injector: this.injector },
    );
  }

  protected open(key: number | null): void {
    this.opened.set(key);
  }

  protected problemsOf(key: number): readonly Problem[] {
    return this.byKey().get(key) ?? NONE;
  }

  /** The problems the open item does not show next to a field. */
  protected unplaced(problems: readonly Problem[], open: boolean): readonly Problem[] {
    return open ? problems.filter((p) => !(p.field in ITEM_FIELDS)) : problems;
  }

  protected toggle(key: number): void {
    if (this.collapsed().has(key)) this.expand(key);
    else this.collapsed.update((keys) => new Set(keys).add(key));
  }

  private expand(key: number): void {
    this.collapsed.update((keys) => new Set([...keys].filter((k) => k !== key)));
  }

  protected toggleAll(): void {
    this.collapsed.set(new Set(this.allCollapsed() ? [] : this.draft().map((s) => s.key)));
  }

  protected addSection(): void {
    const section = newSection();
    this.draft.update((draft) => [...draft, section]);
    this.open(section.key);
    this.focusAfterRender(`[data-key="${section.key}"] .names input`);
  }

  protected rename(section: SectionDraft, lang: keyof TextDraft, value: string): void {
    const name = { ...section.name, [lang]: value };
    this.draft.update((draft) => changeSection(draft, section.key, { name }));
  }

  /** The button keeps the focus for the next step. At the end of the list it is disabled, so the other one takes it. */
  protected shiftSection(key: number, index: number, delta: 1 | -1): void {
    this.draft.update((draft) => moveSection(draft, index, delta));
    const [up, down] = ['up', 'down'].map((way) => `[data-key="${key}"] .section-${way}:enabled`);
    this.focusAfterRender(...(delta < 0 ? [up, down] : [down, up]));
  }

  protected async removeSection(section: SectionDraft, name: string): Promise<void> {
    const sure =
      !section.items.length ||
      (await this.confirm.ask({
        titleKey: 'catalog.checklists.removeSection',
        messageKey: 'catalog.checklists.removeSectionMessage',
        params: { name, n: section.items.length },
        acceptKey: 'common.remove',
        danger: true,
      }));
    if (sure) this.draft.update((draft) => draft.filter((s) => s.key !== section.key));
  }

  protected addItem(sectionKey: number): void {
    const item = newItem();
    this.draft.update((draft) => insertItems(draft, sectionKey, [item]));
    this.open(item.key);
  }

  /** From the menu. It is shown where it went, and its menu keeps the focus for the next step. */
  protected move(key: number, delta: 1 | -1): void {
    this.draft.update((draft) => moveItem(draft, key, delta));
    const section = this.draft().find((s) => s.items.some((item) => item.key === key));
    if (section) this.expand(section.key);
    this.focusAfterRender(`[data-key="${key}"] .item-menu`);
  }

  protected moveTo(key: number, sectionKey: number): void {
    this.draft.update((draft) => placeItem(draft, key, sectionKey));
    this.expand(sectionKey);
  }

  protected offerExisting(sectionKey: number): void {
    this.adding.update((key) => (key === sectionKey ? null : sectionKey));
    this.existing.reset();
    this.failed.set(false);
  }

  /** The list does not say everything about an item, so each chosen one is read. */
  protected putExisting(sectionKey: number): void {
    const ids = this.existing.value.slice(0, MAX_ITEMS - this.count());
    if (!ids.length) return;
    const api = this.apis.for('catalog.skill_item');
    this.reading.set(true);
    this.failed.set(false);
    forkJoin(ids.map((id) => api.get(id)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (entries) => {
          const items: ItemDraft[] = entries.map(fromSkillItem);
          this.draft.update((draft) => insertItems(draft, sectionKey, items));
          this.reading.set(false);
          this.existing.reset();
          this.adding.set(null);
        },
        error: () => {
          this.reading.set(false);
          this.failed.set(true);
        },
      });
  }

  /** Enter in a field of an item must not save the whole checklist. */
  protected keepOpen(event: Event): void {
    if (event.target instanceof HTMLInputElement) event.preventDefault();
  }

  /** The first selector that finds something. */
  private focusAfterRender(...selectors: string[]): void {
    const find = (selector: string) => this.host.nativeElement.querySelector<HTMLElement>(selector);
    afterNextRender(
      () =>
        selectors
          .map(find)
          .find((found) => !!found)
          ?.focus(),
      {
        injector: this.injector,
      },
    );
  }
}
