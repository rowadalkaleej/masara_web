import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BarAction,
  DefinitionTypes,
  LoadFailed,
  PageHeader,
  ReviewBadge,
  StatusBadge,
  TitleActions,
  usageLabel,
  listAbove,
  Skeleton,
  WaitsDirective,
  Sentence,
  focusAfterRemoval,
} from '@shared';
import { DefinitionHistory } from '@shared/definitions-ui';
import { P } from '../data-access/permissions';
import { EntryPage } from './entry-page';

/** For the parts of an entry's page: a card per heading, with its values under one another. */
export const ENTRY_STYLES = `
  .parts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr));
    align-items: start;
    gap: 16px;
  }
  .parts .card {
    margin: 0;
    min-inline-size: 0;
  }
  .fields {
    display: grid;
    grid-template-columns: minmax(8rem, 13rem) minmax(0, 1fr);
    gap: 8px 12px;
    margin: 0;
  }
  .fields dt {
    font-size: 13px;
    font-weight: 500;
    line-height: 20px;
    color: var(--color-text-secondary);
  }
  .fields dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .editor {
    display: grid;
    gap: 16px;
  }
  @media (max-width: 600px) {
    .fields {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    .fields dd {
      margin-block-end: 12px;
    }
  }
`;

/**
 * What the pages of `EntryPage` share: the title with the actions, the state and review marks, the form around the parts
 * of the page, what uses the entry, and its history. While the entry is edited there are no actions, because they read the
 * entry again. Project the parts, and with `after` what stands below the form.
 */
@Component({
  selector: 'app-entry-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    LoadFailed,
    ReviewBadge,
    StatusBadge,
    DefinitionHistory,
    MatButton,
    Skeleton,
    TitleActions,
    WaitsDirective,
    Sentence,
  ],
  template: `
    @let p = page();
    @let i18n = p.config().i18n;
    @if (p.failed()) {
      <app-page-header [title]="i18n + '.title' | transloco" [above]="above()" />
      <app-load-failed data-removes (retry)="p.load()" />
    } @else if (!p.ready()) {
      <app-skeleton kind="form" />
    } @else {
      <app-page-header [title]="p.title()" [subtitle]="subtitle()" [above]="above()">
        <app-title-actions
          actions
          [inBar]="actions()"
          [menuOrder]="['review', 'toggle', 'delete']"
        />
      </app-page-header>
      <div class="alert alert-info">{{ i18n + '.note' | transloco }}</div>
      @if (!p.canManage()) {
        <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
      }

      @if (p.entry(); as d) {
        <div class="card summary">
          <span class="mono" dir="ltr">{{ d.code }}</span>
          <app-status-badge [status]="d.isActive ? 'active' : 'inactive'" />
          @if (!d.reviewedAt) {
            <app-review-badge />
          }
          <ng-content select="[summary]" />
        </div>
      }

      <form [formGroup]="p.form" (ngSubmit)="p.save()" novalidate>
        <ng-content />
        @if (p.editing()) {
          <div class="footer">
            @for (e of p.formErrors(); track e) {
              <div class="alert alert-danger" role="alert">
                <app-sentence [key]="e" [params]="p.errorArgs()" />
              </div>
            }
            @if (p.conflict()) {
              <div class="alert alert-danger" role="alert">
                {{ 'definitions.form.conflict' | transloco }}
                <button type="button" class="reload link-button" data-removes (click)="p.load()">
                  {{ 'definitions.form.reload' | transloco }}
                </button>
              </div>
            }
            <div class="form-actions">
              <button matButton type="button" [appWaits]="p.saving()" (click)="p.cancel()">
                {{ 'common.cancel' | transloco }}
              </button>
              <button matButton="filled" type="submit" [appWaits]="p.saving()">
                {{ 'common.save' | transloco }}
              </button>
            </div>
          </div>
        }
      </form>

      <ng-content select="[after]" />

      @if (!p.editing() && p.entry(); as d) {
        @if (p.usageFailed()) {
          <div class="card below">
            <app-load-failed (retry)="p.refresh()" />
          </div>
        } @else if (p.usageTotal()) {
          <section class="card below" aria-labelledby="uses">
            <h2 class="card-title" id="uses">{{ 'definitions.tabs.usage' | transloco }}</h2>
            <ul class="usage">
              @for (u of p.usage(); track u.kind) {
                <li>
                  <span>{{ label(u.kind) }}</span> · <strong>{{ u.count }}</strong>
                </li>
              }
            </ul>
            @if (p.canDelete()) {
              <p class="muted">{{ 'definitions.usage.cannotDelete' | transloco }}</p>
            }
          </section>
        }
        @if (canViewHistory()) {
          <section class="card below">
            <button
              matButton
              type="button"
              [attr.aria-expanded]="showHistory()"
              (click)="showHistory.set(!showHistory())"
            >
              {{ 'audit.history' | transloco }}
            </button>
            @if (showHistory()) {
              <app-definition-history
                [config]="p.config()"
                [id]="d.id"
                [version]="version()"
                (refused)="historyRefused.set(true)"
              />
            }
          </section>
        }
      }
    }
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin-block-end: 16px;
    }
    .footer {
      margin-block-start: 16px;
    }
    .below {
      margin-block-start: 16px;
    }
    .usage {
      margin: 0;
    }
  `,
})
export class EntryFrame {
  private readonly auth = inject(AuthService);
  private readonly types = inject(DefinitionTypes);

  readonly page = input.required<EntryPage>();
  readonly subtitle = input<string>();

  protected readonly above = computed(() => listAbove(this.page().config(), this.types));
  constructor() {
    focusAfterRemoval(() => [this.page().failed(), this.page().conflict()]);
  }

  /** The main one stands last. */
  protected readonly actions = computed<BarAction[]>(() => {
    const p = this.page();
    const entry = p.entry();
    if (!entry || p.editing()) return [];
    const waits = p.busy();
    const all: (BarAction | false)[] = [
      p.canDelete() &&
        p.usageTotal() === 0 && {
          key: 'delete',
          labelKey: 'definitions.actions.delete',
          icon: 'delete',
          waits,
          run: () => void p.remove(entry),
        },
      p.canManage() &&
        !p.alwaysActive() && {
          key: 'toggle',
          labelKey: entry.isActive
            ? 'definitions.actions.deactivate'
            : 'definitions.actions.activate',
          menuIcon: entry.isActive ? 'block' : 'check_circle',
          waits,
          run: () => void p.toggle(entry),
        },
      p.canManage() &&
        !entry.reviewedAt && {
          key: 'review',
          labelKey: 'definitions.actions.review',
          icon: 'verified',
          waits,
          run: () => void p.markReviewed(entry),
        },
      p.canManage() && {
        key: 'edit',
        labelKey: 'definitions.actions.edit',
        icon: 'edit',
        isMain: true,
        waits,
        run: () => p.edit(),
      },
    ];
    return all.filter((action) => action !== false);
  });
  protected readonly showHistory = signal(false);
  /** By the answer of the API: it asks for the permission in the whole organization, not in a branch. */
  protected readonly historyRefused = signal(false);
  protected readonly canViewHistory = computed(
    () => this.auth.hasPermission(P.auditView) && !this.historyRefused(),
  );
  /** Another one after each change, also of what the catalog keeps about the entry in other tables. */
  protected readonly version = computed(
    () => (this.page().entry()?.version ?? 0) + this.page().changes(),
  );

  protected label(kind: string): string {
    return usageLabel(kind, this.types, this.page().t);
  }
}
