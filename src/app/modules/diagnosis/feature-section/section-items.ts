import { ComponentType } from '@angular/cdk/portal';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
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
import {
  ConfirmService,
  LocalNamePipe,
  focusAfterRemoval,
  localName,
  localText,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { ParentAnswer } from '../data-access/parent-item-models';
import {
  BilingualText,
  RatingRange,
  SectionChecklist,
  SectionDetails,
  SectionItem,
} from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { DialogResult, diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';
import { wholePercent } from '../ui/section-ui';
import { AddChecklistDialog } from './add-checklist-dialog';
import { AddItemsDialog } from './add-items-dialog';
import { AnswerForm } from './section-form';
import { SectionItemRow } from './section-item-row';

/** Items under one heading: a section of a checklist, or a skill area for the items that no checklist brought. */
interface Area {
  key: string;
  name: BilingualText;
  /** Undefined for a skill area: its percentage is shown with those of the others. */
  percentage?: number | null;
  items: SectionItem[];
  /** The items above the student's age. */
  above: SectionItem[];
}

interface Block {
  key: string;
  /** Null for the items that no checklist brought. */
  checklist: SectionChecklist | null;
  areas: Area[];
}

function area(
  key: string,
  name: BilingualText,
  items: readonly SectionItem[],
  percentage?: number | null,
): Area {
  return {
    key,
    name,
    percentage,
    items: items.filter((i) => !i.isAboveAge),
    above: items.filter((i) => i.isAboveAge),
  };
}

/** By skill area, in the order the skill areas first appear. */
function bySkillArea(items: readonly SectionItem[]): Area[] {
  return [...new Map(items.map((i) => [i.skillArea.id, i.skillArea])).values()].map((a) =>
    area(
      a.id,
      { ar: a.nameAr, en: a.nameEn },
      items.filter((i) => i.skillArea.id === a.id),
    ),
  );
}

const isSame = (a: BilingualText, b: BilingualText | null) => a.ar === b?.ar && a.en === b.en;

/**
 * The skill items of a section: those of each checklist under its own sections, and the others by skill area. Read only
 * without a form. Items and checklists are added and removed here; that is saved at once, apart from the form.
 */
@Component({
  selector: 'app-section-items',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslocoPipe,
    LocalNamePipe,
    MatButton,
    MatIcon,
    SectionItemRow,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.sections.items.title' | transloco }}</h2>
        <div class="actions">
          @if (section().canEditItems) {
            <button
              matButton="outlined"
              type="button"
              data-after-removal="add"
              [appWaits]="busy()"
              (click)="addItems()"
            >
              <mat-icon svgIcon="add" /> {{ 'diagnosis.sections.items.add' | transloco }}
            </button>
          }
          @if (section().canFill) {
            <button matButton="outlined" type="button" [appWaits]="busy()" (click)="addChecklist()">
              <mat-icon svgIcon="add" /> {{ 'diagnosis.sections.checklists.add' | transloco }}
            </button>
          }
        </div>
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (has('Rating')) {
        <ul class="scale" [attr.aria-label]="'diagnosis.sections.items.scale' | transloco">
          @for (m of section().ratingMeanings; track m.from) {
            <li>
              <bdi dir="ltr" class="range">{{ range(m) }}</bdi>&ngsp;<bdi>{{ m | localName }}</bdi>
            </li>
          }
        </ul>
      }
      @if (section().items.length) {
        <p class="weak-point-line">
          <strong>
            {{ 'diagnosis.weakPointLine.title' | transloco }}:
            <bdi dir="ltr">{{ section().weakPointLine }}</bdi> </strong
          >&ngsp;
          <span class="muted">{{ 'diagnosis.sections.weakPoints.rule' | transloco }}</span>
        </p>
      }
      @if (section().skillAreas.length) {
        <h3>{{ 'diagnosis.sections.checklists.skillAreas' | transloco }}</h3>
        @if (unsaved()) {
          <p class="muted">{{ 'diagnosis.sections.checklists.lastSaveNote' | transloco }}</p>
        }
        <dl class="skill-areas">
          @for (a of section().skillAreas; track a.skillArea.id) {
            <div>
              <dt>
                <bdi>{{ a.skillArea | localName }}</bdi>
              </dt>
              <dd>
                <ng-container *ngTemplateOutlet="percent; context: { $implicit: a.percentage }" />
              </dd>
            </div>
          }
        </dl>
      }
      @if (section().checklists.length > 1) {
        <p class="muted">{{ 'diagnosis.sections.checklists.onTwo' | transloco }}</p>
      }
      @if (answers() && has('YesNo')) {
        <p class="muted keys">{{ 'diagnosis.sections.items.keys' | transloco }}</p>
      }
      @for (b of blocks(); track b.key) {
        <div class="block" [class.checklist]="b.checklist">
          @if (b.checklist; as c) {
            <h3 class="checklist-name">
              <bdi>{{ text(c.name) }}</bdi>&ngsp;<span class="muted">
                {{ 'diagnosis.sections.checklists.version' | transloco: { n: c.versionNumber } }}
              </span>
            </h3>
          }
          @for (a of b.areas; track a.key) {
            <div class="area">
              @if (a.percentage === undefined) {
                <h3>
                  <bdi>{{ text(a.name) }}</bdi>
                </h3>
              } @else {
                <div class="area-title">
                  <h4 class="area-name">
                    <bdi>{{ text(a.name) }}</bdi>
                  </h4>
                  <span>
                    <span class="percentage">
                      <ng-container
                        *ngTemplateOutlet="percent; context: { $implicit: a.percentage }"
                      />
                    </span>
                    @if (unsaved()) {
                      <span class="muted">
                        {{ 'diagnosis.sections.checklists.ofLastSave' | transloco }}
                      </span>
                    }
                  </span>
                </div>
              }
              <ng-container *ngTemplateOutlet="rows; context: { $implicit: a.items }" />
              @if (a.above.length) {
                @let isOpen = opened().has(a.key);
                <button
                  matButton
                  type="button"
                  class="fold"
                  [attr.aria-expanded]="isOpen"
                  (click)="toggle(a.key)"
                >
                  <mat-icon [svgIcon]="isOpen ? 'keyboard_arrow_up' : 'keyboard_arrow_down'" />
                  {{ 'diagnosis.sections.items.aboveAgeItems' | transloco }}
                  <bdi dir="ltr">({{ a.above.length }})</bdi>
                  <span class="cdk-visually-hidden">{{ text(a.name) }}</span>
                </button>
                @if (isOpen) {
                  <p class="muted">{{ 'diagnosis.sections.items.aboveAgeNote' | transloco }}</p>
                  <ng-container *ngTemplateOutlet="rows; context: { $implicit: a.above }" />
                }
              }
            </div>
          }
        </div>
      } @empty {
        <p class="muted">{{ 'diagnosis.sections.items.empty' | transloco }}</p>
      }
    </section>

    <ng-template #rows let-items>
      @for (item of $any(items); track item.id) {
        <app-section-item-row
          class="item"
          [item]="item"
          [meanings]="section().ratingMeanings"
          [earlierMeanings]="section().earlierRatingMeanings"
          [form]="answers()?.controls?.[item.id] ?? null"
          [parentAnswer]="parentAnswers().get(item.id) ?? null"
          (answered)="focusNext()"
        >
          @if (section().canEditItems) {
            <button matButton type="button" data-removes [appWaits]="busy()" (click)="remove(item)">
              {{ 'diagnosis.sections.items.remove' | transloco }}
              <span class="cdk-visually-hidden">{{ item | localName }}</span>
            </button>
          }
        </app-section-item-row>
      }
    </ng-template>

    <ng-template #percent let-value>
      @if (value === null) {
        <span class="muted">{{ 'diagnosis.sections.checklists.nothingToCount' | transloco }}</span>
      } @else {
        <bdi dir="ltr" class="number">{{ whole(value) }}</bdi>
      }
    </ng-template>
  `,
  styles: `
    .title,
    .area-title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .title {
      margin-block-end: 12px;
    }
    .title .card-title {
      margin: 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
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
    .range,
    .number {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    p {
      margin: 4px 0;
    }
    .weak-point-line {
      margin-block: 0 16px;
    }
    .skill-areas {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
      gap: 0 24px;
      margin: 8px 0 16px;
    }
    .skill-areas > div {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding-block: 8px;
      border-block-end: 1px solid var(--color-border);
    }
    .skill-areas dt {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .skill-areas dd {
      margin: 0;
      white-space: nowrap;
    }
    .keys {
      margin-block-end: 12px;
    }
    /* For whoever has a keyboard, not on a phone. */
    @media (hover: none) {
      .keys {
        display: none;
      }
    }
    .area + .area,
    .block + .block {
      margin-block-start: 16px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    h3,
    h4 {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
      overflow-wrap: anywhere;
    }
    .checklist-name {
      margin-block-end: 12px;
      font-size: 17px;
    }
    .checklist-name .muted {
      font-size: 13px;
      font-weight: 400;
    }
    .fold {
      margin-block-start: 8px;
    }
  `,
})
export class SectionItems {
  private readonly api = inject(SectionsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);

  readonly section = input.required<SectionDetails>();
  /** Null for a reader. */
  readonly answers = input.required<FormRecord<AnswerForm> | null>();
  /** The guardian's answers, by the id of their item. */
  readonly parentAnswers = input.required<ReadonlyMap<string, ParentAnswer>>();
  /** Shared with the page: only one change can go with a version. */
  readonly busy = model.required<boolean>();
  readonly changed = output<SectionDetails>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly whole = wholePercent;
  protected readonly error = signal<string | null>(null);
  /** The areas whose items above the student's age are shown. */
  protected readonly opened = signal<ReadonlySet<string>>(new Set());

  protected readonly blocks = computed<Block[]>(() => {
    const { items, checklists } = this.section();
    const loose = items.filter((i) => !i.checklistId);
    return [
      ...(loose.length ? [{ key: 'items', checklist: null, areas: bySkillArea(loose) }] : []),
      ...checklists.map((c) => {
        const own = items.filter((i) => i.checklistId === c.checklistId);
        return {
          key: c.checklistId,
          checklist: c,
          areas: c.sections.map((s, n) =>
            area(
              `${c.checklistId}/${n}`,
              s.name,
              own.filter((i) => isSame(s.name, i.checklistSection)),
              s.percentage,
            ),
          ),
        };
      }),
    ];
  });

  constructor() {
    focusAfterRemoval(this.blocks);
  }

  protected has(type: SectionItem['type']): boolean {
    return this.section().items.some((i) => i.type === type);
  }

  /** The API works out the percentages with each save, so they do not follow what is typed. */
  protected unsaved(): boolean {
    return !!this.answers()?.dirty;
  }

  protected text(name: BilingualText): string {
    return localText(this.language.code(), name);
  }

  protected range({ from, to }: RatingRange): string {
    return from === to ? `${from}` : `${from}–${to}`;
  }

  protected toggle(key: string): void {
    this.opened.update((opened) => {
      const next = new Set(opened);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  /** Opens what is folded over an item with an error: it stops the save, so it has to be seen. */
  unfoldErrors(): void {
    const controls = this.answers()?.controls ?? {};
    const keys = this.blocks()
      .flatMap((b) => b.areas)
      .filter((a) => a.above.some((i) => controls[i.id]?.invalid))
      .map((a) => a.key);
    if (keys.length) this.opened.update((opened) => new Set([...opened, ...keys]));
  }

  /** From the item that has the focus to the answer of the next one on the page. */
  protected focusNext(): void {
    const rows = [...this.host.querySelectorAll('app-section-item-row')];
    const next = rows[rows.findIndex((r) => r.contains(document.activeElement)) + 1];
    (
      next?.querySelector<HTMLElement>('input:checked') ?? next?.querySelector<HTMLElement>('input')
    )?.focus();
  }

  protected addItems(): void {
    this.add(AddItemsDialog);
  }

  protected addChecklist(): void {
    this.add(AddChecklistDialog);
  }

  private add<T>(dialog: ComponentType<T>): void {
    this.error.set(null);
    this.dialog
      .open<T, SectionDetails, DialogResult<SectionDetails>>(dialog, {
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
        this.changed.emit(result.done);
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
        if (mustReload(e)) this.outdated.emit(e);
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
