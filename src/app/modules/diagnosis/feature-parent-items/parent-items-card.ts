import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  LoadFailed,
  LocalNamePipe,
  Tag,
  focusAfterRemoval,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { EducationalDiagnosis } from '../data-access/models';
import { ParentItems } from '../data-access/parent-item-models';
import { ParentItemsApi } from '../data-access/parent-items.api';
import { DxNamePipe, diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';
import {
  ChooseParentItemsData,
  ChooseParentItemsDialog,
  ChooseParentItemsResult,
  bySection,
} from './choose-parent-items-dialog';
import { ParentAnswerText } from '../ui/parent-answer';

/**
 * The parent items of an educational diagnosis: off until a Supervisor chooses some of the sections' skill items for the
 * guardian to answer. Every reader sees which ones were asked and what the guardian answered, for information only.
 */
@Component({
  selector: 'app-parent-items-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    ParentAnswerText,
    Tag,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.parentItems.title' | transloco }}</h2>
        @if (parentItems(); as p) {
          @if (p.canChoose) {
            <div class="actions">
              @if (p.isOn) {
                <button
                  matButton
                  type="button"
                  data-removes
                  [appWaits]="busy()"
                  (click)="turnOff(p)"
                >
                  {{ 'diagnosis.parentItems.turnOff' | transloco }}
                </button>
              }
              <button
                matButton="outlined"
                type="button"
                data-after-removal="add"
                [appWaits]="busy()"
                (click)="choose(p)"
              >
                {{ 'diagnosis.parentItems.choose' | transloco }}
              </button>
            </div>
          }
        }
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (parentItems(); as p) {
        <p>{{ 'diagnosis.parentItems.' + state() | transloco }}</p>
        @if (p.isOn && p.askedAt) {
          <p class="muted">
            {{ 'diagnosis.parentItems.askedBy' | transloco }} <bdi>{{ p.askedBy | dxName }}</bdi> ·
            <bdi>{{ p.askedAt | appDate: 'datetime' }}</bdi>
          </p>
        }
        @for (s of sections(); track s.id) {
          <h3>
            <a [routerLink]="['/diagnosis/sections', s.id]"
              ><bdi>{{ s.discipline | localName }}</bdi></a
            >
          </h3>
          @if (isWithheld(s)) {
            <p class="muted">{{ 'diagnosis.parentItems.sectionHidden' | transloco }}</p>
          }
          <ul>
            @for (i of s.items; track i.itemId) {
              <li class="item">
                <span class="name"
                  ><bdi>{{ i | localName }}</bdi></span
                >
                @if (!i.isChosen) {
                  <app-tag>{{ 'diagnosis.parentItems.noLongerAsked' | transloco }}</app-tag>
                }
                @if (i.answer; as a) {
                  <app-parent-answer [answer]="a" [unit]="i.unit" />
                } @else {
                  <p class="muted">{{ 'diagnosis.parentItems.noAnswerYet' | transloco }}</p>
                }
              </li>
            }
          </ul>
        }
      } @else if (failed()) {
        <app-load-failed (retry)="again.next(null)" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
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
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    p {
      margin: 0 0 8px;
    }
    h3 {
      margin: 16px 0 0;
      font-size: 14px;
      font-weight: 700;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .item {
      padding-block: 12px;
    }
    .item + .item {
      border-block-start: 1px solid var(--color-border);
    }
    .item p {
      margin: 4px 0 0;
    }
    .name {
      margin-inline-end: 8px;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
  `,
})
export class ParentItemsCard {
  private readonly api = inject(ParentItemsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly diagnosis = input.required<EducationalDiagnosis>();

  protected readonly parentItems = signal<ParentItems | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  /** A translation key: why the card is as it is now. */
  protected readonly error = signal<string | null>(null);
  /** Loads the parent items again. The value is the message to keep on the card. */
  protected readonly again = new Subject<string | null>();

  /** Whoever may choose reads every item here; the card lists those that are asked or were answered. */
  protected readonly sections = computed(() =>
    bySection((this.parentItems()?.items ?? []).filter((i) => i.isChosen || i.answer)),
  );

  /** The guardian can answer. */
  private readonly isOpen = computed(() =>
    ['InProgress', 'Submitted'].includes(this.diagnosis().state),
  );
  /** The sections whose items the guardian does not get now, also when they are chosen: hiding wins over the choice. */
  private readonly hiddenSections = computed<ReadonlySet<string>>(() => {
    const { isHiddenFromGuardian, sections } = this.diagnosis();
    return new Set(
      sections
        .filter((s) => this.isOpen() && (isHiddenFromGuardian || s.isHiddenFromGuardian))
        .map((s) => s.id),
    );
  });
  protected readonly state = computed(() => {
    const chosen = this.parentItems()?.items.filter((i) => i.isChosen) ?? [];
    if (!this.parentItems()?.isOn) return 'off';
    if (!this.isOpen()) return 'finished';
    return chosen.every((i) => this.hiddenSections().has(i.sectionId)) ? 'onButHidden' : 'on';
  });

  /**
   * The items come from the sections, and choosing ends with the diagnosis: a change of either loads them again. So does
   * hiding a section, which gives the parent items a new version.
   */
  private readonly basis = computed(() => {
    const { id, state, sections } = this.diagnosis();
    return [
      id,
      state,
      ...sections.map((s) => `${s.id}/${s.itemCount}/${s.isHiddenFromGuardian}`),
    ].join();
  });

  constructor() {
    focusAfterRemoval(this.parentItems);
    merge(toObservable(this.basis).pipe(map(() => null)), this.again)
      .pipe(
        switchMap((message) => {
          this.failed.set(false);
          this.error.set(message);
          return this.api.parentItems(this.diagnosis().id).pipe(
            catchError(() => {
              this.parentItems.set(null);
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((parentItems) => this.parentItems.set(parentItems));
  }

  protected isWithheld({ id, items }: ReturnType<typeof bySection>[number]): boolean {
    return this.hiddenSections().has(id) && items.some((i) => i.isChosen);
  }

  protected choose(parentItems: ParentItems): void {
    this.dialog
      .open<ChooseParentItemsDialog, ChooseParentItemsData, ChooseParentItemsResult>(
        ChooseParentItemsDialog,
        {
          width: '40rem',
          maxWidth: 'calc(100vw - 32px)',
          data: {
            diagnosisId: this.diagnosis().id,
            parentItems,
            reloaded: (latest) => this.parentItems.set(latest),
          },
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) this.again.next(diagnosisErrorKey(result.error));
        else this.saved(result.parentItems);
      });
  }

  protected async turnOff({ version }: ParentItems): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.parentItems.confirmOff.title',
      messageKey: 'diagnosis.parentItems.confirmOff.message',
      acceptKey: 'diagnosis.parentItems.turnOff',
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.api.choose(this.diagnosis().id, version, []).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.saved(saved);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        const key = diagnosisErrorKey(e);
        if (mustReload(e)) this.again.next(key);
        else this.error.set(key);
      },
    });
  }

  private saved(parentItems: ParentItems): void {
    this.error.set(null);
    this.parentItems.set(parentItems);
    this.notifications.success('diagnosis.saved');
  }
}
