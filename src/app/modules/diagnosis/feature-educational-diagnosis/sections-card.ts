import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag } from '@shared';
import { EducationalDiagnosis } from '../data-access/models';
import { SectionSummary } from '../data-access/section-models';
import { GuardianVisibility } from '../feature-guardian-visibility/guardian-visibility';
import { PickSectionDialog, PickSectionResult } from '../feature-section/pick-section-dialog';
import { openReassign } from '../feature-section/reassign-section-dialog';
import { DxNamePipe } from '../ui/diagnosis-ui';
import { SectionStateTag } from '../ui/section-ui';

/**
 * The diagnosis sections of an educational diagnosis, each opening its page. A Supervisor picks them and says who fills
 * each, until the diagnosis is cancelled.
 */
@Component({
  selector: 'app-sections-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    DxNamePipe,
    GuardianVisibility,
    SectionStateTag,
    Tag,
    MatButton,
    MatIcon,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title">{{ 'diagnosis.sections.title' | transloco }}</h2>
        @if (diagnosis().canEdit) {
          <button matButton="outlined" type="button" (click)="pick()">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.sections.pick.action' | transloco }}
          </button>
        }
      </div>
      <ul>
        @for (s of diagnosis().sections; track s.id) {
          <li class="section">
            <div class="about">
              <a [routerLink]="['/diagnosis/sections', s.id]">{{ s.discipline | localName }}</a>
              <app-section-state [state]="s.state" />
              @if (s.needsReassign) {
                <app-tag tone="warning">{{
                  'diagnosis.sections.needsReassign' | transloco
                }}</app-tag>
              }
              @if (s.isFromOutsideReport) {
                <app-tag>{{ 'diagnosis.sections.outside.mark' | transloco }}</app-tag>
              }
              <span class="muted line">
                {{ 'diagnosis.sections.filledBy' | transloco }}
                @if (s.assignee) {
                  {{ s.assignee | dxName }}
                } @else {
                  {{ 'diagnosis.sections.supervisors' | transloco }}
                }
                · {{ 'diagnosis.sections.answered' | transloco }}
                <bdi dir="ltr" class="answered">{{ s.answered }} / {{ s.itemCount }}</bdi>
              </span>
              @if (s.signedAt) {
                <span class="muted line">
                  {{ 'diagnosis.sections.signedBy' | transloco }} {{ s.signedBy | dxName }} ·
                  <bdi>{{ s.signedAt | appDate: 'datetime' }}</bdi>
                </span>
              }
              @if (s.state === 'Returned' && s.returnReason) {
                <span class="line">
                  {{ 'diagnosis.sections.returnReason' | transloco }}:
                  <bdi class="reason">{{ s.returnReason }}</bdi>
                </span>
              }
            </div>
            <div class="actions">
              <app-guardian-visibility
                kind="section"
                [partId]="s.id"
                [name]="s.discipline | localName"
                [isHidden]="s.isHiddenFromGuardian"
                [canHide]="diagnosis().canHide && diagnosis().state !== 'Cancelled'"
                [isWithinSight]="
                  diagnosis().state === 'Approved' && !diagnosis().isHiddenFromGuardian
                "
                (changed)="visibilityChanged(s, $event)"
                (outdated)="outdated.emit($event)"
              />
              @if (diagnosis().canEdit && s.state !== 'Signed') {
                <button matButton type="button" (click)="reassign(s)">
                  {{ 'diagnosis.sections.give.reassign' | transloco }}
                  <span class="cdk-visually-hidden">{{ s.discipline | localName }}</span>
                </button>
              }
            </div>
          </li>
        } @empty {
          <li class="muted">{{ 'diagnosis.sections.empty' | transloco }}</li>
        }
      </ul>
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
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .section {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-block: 12px;
    }
    .section + .section {
      border-block-start: 1px solid var(--color-border);
    }
    .about {
      display: flex;
      flex: 1 1 14rem;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
    .about a {
      font-weight: 500;
    }
    .line {
      flex-basis: 100%;
      font-size: 13px;
    }
    .reason {
      white-space: pre-wrap;
    }
    .answered {
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class SectionsCard {
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly diagnosis = input.required<EducationalDiagnosis>();
  readonly changed = output<EducationalDiagnosis>();
  /** The page has to load the diagnosis again, and say why when there is an error. */
  readonly outdated = output<ApiError | null>();

  protected pick(): void {
    this.dialog
      .open<PickSectionDialog, EducationalDiagnosis, PickSectionResult>(PickSectionDialog, {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        data: this.diagnosis(),
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated.emit(result.error);
          return;
        }
        this.changed.emit(result.diagnosis);
        this.notifications.success('diagnosis.sections.pick.done');
      });
  }

  protected visibilityChanged(section: SectionSummary, isHiddenFromGuardian: boolean): void {
    const diagnosis = this.diagnosis();
    this.changed.emit({
      ...diagnosis,
      sections: diagnosis.sections.map((s) =>
        s.id === section.id ? { ...s, isHiddenFromGuardian } : s,
      ),
    });
  }

  protected reassign(section: SectionSummary): void {
    openReassign(this.dialog, {
      sectionId: section.id,
      diagnosisId: this.diagnosis().id,
    }).subscribe((result) => {
      if ('error' in result) {
        this.outdated.emit(result.error);
        return;
      }
      this.outdated.emit(null);
      this.notifications.success('diagnosis.sections.give.done');
    });
  }
}
