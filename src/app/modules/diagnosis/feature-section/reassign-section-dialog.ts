import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, LocalNamePipe } from '@shared';
import { EMPTY, Observable, of, switchMap } from 'rxjs';
import { SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { StaffPicker } from '../feature-care-team/staff-picker';
import { diagnosisErrorKey, isOutdated } from '../ui/diagnosis-ui';

export interface ReassignSectionData {
  sectionId: string;
  diagnosisId: string;
}

/** Closes with the changed section, or with the error when the page behind is out of date. */
export type ReassignSectionResult = { section: SectionDetails } | { error: ApiError };

/** Opens the dialog. Nothing comes out when it is closed without a choice. */
export function openReassign(
  dialog: MatDialog,
  data: ReassignSectionData,
): Observable<ReassignSectionResult> {
  return dialog
    .open<ReassignSectionDialog, ReassignSectionData, ReassignSectionResult>(
      ReassignSectionDialog,
      { width: '40rem', maxWidth: 'calc(100vw - 32px)', data },
    )
    .afterClosed()
    .pipe(switchMap((result) => (result ? of(result) : EMPTY)));
}

/** Gives an unsigned section to another staff member, or to the Supervisors. What was filled in stays. */
@Component({
  selector: 'app-reassign-section-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LoadFailed,
    LocalNamePipe,
    StaffPicker,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ 'diagnosis.sections.give.reassign' | transloco }}
      @if (section(); as s) {
        · {{ s.discipline | localName }}
      }
    </h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (section(); as s) {
        <p class="muted">{{ 'diagnosis.sections.give.joins' | transloco }}</p>
        @if (s.assignee) {
          <p>
            <button matButton="outlined" type="button" [disabled]="busy()" (click)="give(null)">
              {{ 'diagnosis.sections.give.keep' | transloco }}
            </button>
          </p>
        }
        <app-staff-picker
          searchId="section-staff-search"
          actionKey="diagnosis.sections.give.one"
          [find]="find"
          [except]="current()"
          [busy]="busy()"
          (chosen)="give($event.user.id)"
        />
      } @else if (failed()) {
        <app-load-failed (retry)="load()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [disabled]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
  `,
})
export class ReassignSectionDialog {
  private readonly api = inject(SectionsApi);
  private readonly ref =
    inject<MatDialogRef<ReassignSectionDialog, ReassignSectionResult>>(MatDialogRef);
  private readonly data = inject<ReassignSectionData>(MAT_DIALOG_DATA);

  /** Read here because the lists that open the dialog do not carry the section's version. */
  protected readonly section = signal<SectionDetails | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly find = (search: string) => this.api.assignees(this.data.diagnosisId, search);
  /** Who has it now. Someone who left the care team can be given it again, and joins again. */
  protected readonly current = computed(() => {
    const s = this.section();
    return s && !s.needsReassign ? (s.assignee?.id ?? null) : null;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.api.section(this.data.sectionId).subscribe({
      next: (section) => this.section.set(section),
      error: (e: ApiError) => {
        if (e.code.startsWith('diagnosis.')) this.ref.close({ error: e });
        else this.failed.set(true);
      },
    });
  }

  protected give(assigneeId: string | null): void {
    const section = this.section();
    if (!section || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.assign(section, assigneeId).subscribe({
      next: (changed) => this.ref.close({ section: changed }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code.startsWith('diagnosis.') || isOutdated(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
