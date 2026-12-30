import { ChangeDetectionStrategy, Component, computed, inject, viewChildren } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { AuthService, BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { EmptyState, LocalNamePipe, PageHeader } from '@shared';
import { P } from '../data-access/permissions';
import { timeOffKinds } from '../data-access/time-off';
import { RoomsCard } from './rooms-card';
import { SchoolCalendarCard } from './school-calendar-card';
import { TimeOffAdder } from './time-off-adder';
import { TimeOffCard } from './time-off-card';
import { EDUCATION_ABOVE } from '../ui/pages-above';

/**
 * What the active branch's schedule needs before a week is built (masara_docs#92): school days and their length, Rooms,
 * days off and absences. Each part has its own permission and is there only for those who hold it.
 */
@Component({
  selector: 'app-scheduling-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    EmptyState,
    SchoolCalendarCard,
    RoomsCard,
    TimeOffCard,
    MatButton,
    MatIcon,
  ],
  template: `
    <app-page-header
      [title]="'education.scheduling.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
    >
      <div actions>
        @if (branchIds().length && timeOffKinds().length) {
          <button matButton="filled" type="button" (click)="addTimeOff()">
            <mat-icon svgIcon="event_busy" /> {{ 'education.scheduling.addTimeOff' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    <!-- Tracked by the branch: another branch gets new cards, so nothing asked or typed for the last one shows there. -->
    @for (id of branchIds(); track id) {
      <div class="cards">
        @if (canCalendar()) {
          <app-school-calendar-card [branchId]="id" />
        }
        @if (canRooms()) {
          <app-rooms-card [branchId]="id" />
        }
        @for (kind of timeOffKinds(); track kind) {
          <app-time-off-card [branchId]="id" [kind]="kind" />
        }
      </div>
    } @empty {
      <app-empty-state [title]="'education.noBranch' | transloco" />
    }
  `,
  styles: `
    .cards {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
  `,
})
export class SchedulingSettings {
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly adder = inject(TimeOffAdder);
  protected readonly above = [EDUCATION_ABOVE];
  private readonly timeOffCards = viewChildren(TimeOffCard);

  protected readonly branch = this.context.activeBranch;
  /** The active branch, or none. */
  protected readonly branchIds = computed(() => {
    const id = this.context.activeBranchId();
    return id ? [id] : [];
  });
  protected readonly canCalendar = computed(() => this.auth.hasPermission(P.branchCalendarManage));
  protected readonly canRooms = computed(() => this.auth.hasPermission(P.roomsManage));
  protected readonly timeOffKinds = timeOffKinds();

  protected async addTimeOff(): Promise<void> {
    const [branchId] = this.branchIds();
    const added = await this.adder.add(branchId, this.timeOffKinds());
    this.timeOffCards()
      .find((card) => card.kind() === added)
      ?.reload();
  }
}
