import {
  ChangeDetectionStrategy,
  Component,
  EnvironmentInjector,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, HasUnsavedChanges } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { CancelDialog } from './cancel-dialog';
import { CompleteDialog, CompleteResult } from './complete-dialog';
import { DeleteDialog, DeleteResult } from './delete-dialog';
import { ExtendDialog } from './extend-dialog';
import { PartDialog } from './iep-dialog';
import { END_TITLE } from './iep-titles';
import { placeLeader } from './place-list';
import { reDiagnosisOpener } from './re-diagnosis';

/**
 * What is rarely done with the whole IEP: moving its end date, ending it, and deleting a Draft. It is one quiet button in the title bar, and each
 * step takes a second press and a dialog. The page keeps it in place once the IEP ended, because it still asks about the next
 * step then.
 */
@Component({
  selector: 'app-end-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger],
  template: `
    @let i = store.iep();
    @if (i && (i.canChangeEndDate || i.canComplete || i.canCancel || i.canDelete)) {
      <button matButton="outlined" type="button" [matMenuTriggerFor]="menu">
        {{ menuKey() | transloco }}
        <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
      </button>
      <mat-menu #menu="matMenu" xPosition="before">
        @if (i.canChangeEndDate) {
          <button mat-menu-item type="button" (click)="extending.open(null, back)">
            {{ 'iep.ending.extend.open' | transloco }}
          </button>
        }
        @if (i.canComplete) {
          <button mat-menu-item type="button" (click)="completing.open(null, completed)">
            {{ 'iep.ending.complete.open' | transloco }}
          </button>
        }
        @if (i.canCancel) {
          <button mat-menu-item type="button" (click)="cancelling.open(null, back)">
            {{ 'iep.ending.cancel.open' | transloco }}
          </button>
        }
        @if (i.canDelete) {
          <button mat-menu-item type="button" (click)="deleting.open(null, deleted)">
            {{ 'iep.deletion.open' | transloco }}
          </button>
        }
      </mat-menu>
    }
  `,
})
export class EndMenu implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  /** Of the route: the screen that has the menu can be gone when a dialog closes. */
  private readonly injector = inject(EnvironmentInjector);
  private readonly router = inject(Router);
  private readonly leadTo = placeLeader();
  private readonly openReDiagnosis = reDiagnosisOpener();
  protected readonly store = inject(IepStore);
  private readonly trigger = viewChild(MatMenuTrigger);

  protected readonly extending = new PartDialog<ExtendDialog, null, string>(ExtendDialog);
  protected readonly completing = new PartDialog<CompleteDialog, null, CompleteResult>(
    CompleteDialog,
  );
  protected readonly cancelling = new PartDialog<CancelDialog, null, string>(CancelDialog);

  protected readonly deleting = new PartDialog<DeleteDialog, null, DeleteResult>(DeleteDialog);
  protected readonly menuKey = computed(() => {
    const iep = this.store.iep();
    if (iep?.status !== 'Draft') return 'iep.ending.menu';
    return iep.canDelete ? 'iep.ending.menuOfDraftOrDelete' : 'iep.ending.menuOfDraft';
  });

  hasUnsavedChanges(): boolean {
    return [this.extending, this.cancelling, this.deleting].some((d) => d.hasUnsavedChanges());
  }

  /** The item of the menu that opened the dialog is gone, so the focus needs a place. */
  protected readonly back = (place: string | undefined): void => {
    const to = place ?? (this.store.iep()?.ended ? END_TITLE : null);
    if (to) afterNextRender(() => this.leadTo(to), { injector: this.injector });
    else this.trigger()?.focus();
  };

  protected readonly completed = (result: CompleteResult | undefined): void => {
    this.back(result?.place);
    if (result?.isDone && this.store.iep()?.canStartReDiagnosis) void this.offerReDiagnosis();
  };

  protected readonly deleted = (result: DeleteResult | undefined): void => {
    if (result === 'cancel') {
      this.cancelling.open(null, this.back);
    } else if (result === 'deleted') {
      void this.router.navigate(['/iep/students', this.store.iep()!.student.id]);
    } else {
      this.back(undefined);
    }
  };

  private async offerReDiagnosis(): Promise<void> {
    const studentId = this.store.iep()?.student.id;
    if (!studentId) return;
    const starts = await this.confirm.ask({
      titleKey: 'iep.ending.reDiagnosis.title',
      messageKey: 'iep.ending.reDiagnosis.message',
      acceptKey: 'iep.ending.reDiagnosis.start',
      cancelKey: 'iep.ending.reDiagnosis.notNow',
    });
    if (starts) await this.openReDiagnosis(studentId, (key) => this.store.error.set(key));
  }
}
