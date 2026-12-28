import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { SP } from '../data-access/permissions';
import { ErasureDialogs } from '../ui/erasure-dialogs';
import { EndedTab } from './ended-tab';
import { LosesByLeaving } from './erasure-leave.guard';
import { ErasureStore } from './erasure.store';
import { HoldsTab } from './holds-tab';
import { RecipientsCard } from './recipients-card';
import { RequestsTab } from './requests-tab';

/** The tabs of who decides, in their order. `?tab=ended` opens one. */
const TABS = ['requests', 'ended', 'holds'];

/**
 * Erasing student data: the requests, and for who decides also the students whose period has ended, and the holds. Who
 * received erased data stands above the tabs, because it is said once.
 */
@Component({
  selector: 'app-erasure-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    RecipientsCard,
    RequestsTab,
    EndedTab,
    HoldsTab,
    MatTabGroup,
    MatTab,
    MatTabContent,
  ],
  providers: [ErasureStore, ErasureDialogs],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header [title]="'students.erasure.title' | transloco" />
    @if (store.erased().length) {
      <app-recipients-card
        [erased]="store.erased()"
        [busy]="store.erasing()"
        (done)="store.forget()"
      />
    }
    @if (canDecide()) {
      <mat-tab-group
        mat-stretch-tabs="false"
        [selectedIndex]="tab()"
        (selectedIndexChange)="show($event)"
      >
        <mat-tab [label]="'students.erasure.tabs.requests' | transloco">
          <ng-template matTabContent>
            <div class="tab"><app-requests-tab /></div>
          </ng-template>
        </mat-tab>
        <mat-tab [label]="'students.erasure.tabs.ended' | transloco">
          <ng-template matTabContent>
            <div class="tab"><app-ended-tab /></div>
          </ng-template>
        </mat-tab>
        <mat-tab [label]="'students.erasure.tabs.holds' | transloco">
          <ng-template matTabContent>
            <div class="tab"><app-holds-tab /></div>
          </ng-template>
        </mat-tab>
      </mat-tab-group>
    } @else {
      <app-requests-tab />
    }
  `,
  styles: `
    .tab {
      padding-block: 16px;
    }
    /* On paper there are only the names. */
    @media print {
      mat-tab-group,
      app-requests-tab {
        display: none;
      }
    }
  `,
})
export class ErasurePage implements LosesByLeaving {
  private readonly auth = inject(AuthService);
  protected readonly store = inject(ErasureStore);
  protected readonly canDecide = computed(() => this.auth.hasPermission(SP.erasureDecide));
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly tab = computed(() =>
    Math.max(0, TABS.indexOf(this.params().get('tab') ?? '')),
  );

  protected show(index: number): void {
    if (index === this.tab()) return;
    const tab = index ? TABS[index] : null;
    void this.router.navigate([], { queryParams: { tab }, queryParamsHandling: 'merge' });
  }

  lostByLeaving(): string | null {
    if (this.store.erasing()) return 'students.erasure.leave.running';
    return this.store.erased().length ? 'students.erasure.leave.recipients' : null;
  }

  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.lostByLeaving()) event.preventDefault();
  }
}
