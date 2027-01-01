import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TextLangDirective } from '@shared';
import { IepStudent } from '../data-access/models';
import { OverviewReason } from '../data-access/overview-models';
import { IepStudentNamePipe } from '../ui/iep-ui';
import { OverviewReasonLine } from './overview-reason';
import { OverviewStudentDetails } from './overview-student';

/** A student on the overview. A tap on the name opens the rest. */
@Component({
  selector: 'app-overview-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepStudentNamePipe,
    MatIcon,
    OverviewReasonLine,
    OverviewStudentDetails,
    TextLangDirective,
  ],
  template: `
    @let s = student();
    <div class="who">
      <button type="button" [attr.aria-expanded]="isOpen()" (click)="isOpen.set(!isOpen())">
        <mat-icon
          class="arrow"
          [class.open]="isOpen()"
          svgIcon="arrow_drop_down"
          aria-hidden="true"
        />
        <bdi>{{ s | iepStudentName }}</bdi>
      </button>
      <span class="muted">
        <bdi dir="ltr">{{ s.studentNumber }}</bdi>
        @if (note(); as text) {
          · <bdi>{{ text }}</bdi>
        }
      </span>
    </div>
    @if (reason(); as r) {
      <app-overview-reason [reason]="r" [student]="s" [branchId]="branchId()" />
    }
    @if (isOpen()) {
      <app-overview-student [studentId]="s.id" [shown]="reason()" />
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 4px;
      padding-block: 12px;
    }
    .who {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 12px;
    }
    button {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-block-size: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-primary);
      font: inherit;
      font-size: 18px;
      font-weight: 700;
      text-align: start;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    .arrow {
      flex: none;
    }
    .arrow.open {
      transform: scaleY(-1);
    }
    .muted {
      font-size: 14px;
    }
  `,
})
export class OverviewRowItem {
  readonly student = input.required<IepStudent>();
  readonly branchId = input.required<string>();
  /** Null for a student whom the search found, and for one for whom nothing waits. */
  readonly reason = input<OverviewReason | null>(null);
  /** Beside the student number. */
  readonly note = input<string | null>(null);

  protected readonly isOpen = signal(false);
}
