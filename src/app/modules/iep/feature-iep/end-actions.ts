import { EnvironmentInjector, Injectable, afterNextRender, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmService, HasUnsavedChanges, MenuAction } from '@shared';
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
 * What is rarely done with the whole IEP: moving its end date, ending it, and deleting a Draft. It is in the menu of the title bar, and each
 * step takes a second press and a dialog. Provided by the screen that has the title bar, which gives the focus back after a dialog.
 */
@Injectable()
export class EndActions implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  /** Of the route: the screen that has the menu can be gone when a dialog closes. */
  private readonly injector = inject(EnvironmentInjector);
  private readonly router = inject(Router);
  private readonly leadTo = placeLeader();
  private readonly openReDiagnosis = reDiagnosisOpener();
  private readonly store = inject(IepStore);

  private readonly extending = new PartDialog<ExtendDialog, null, string>(ExtendDialog);
  private readonly completing = new PartDialog<CompleteDialog, null, CompleteResult>(
    CompleteDialog,
  );
  private readonly cancelling = new PartDialog<CancelDialog, null, string>(CancelDialog);

  private readonly deleting = new PartDialog<DeleteDialog, null, DeleteResult>(DeleteDialog);

  readonly actions = computed<MenuAction[]>(() => {
    const i = this.store.iep();
    if (!i) return [];
    const all: (MenuAction | false)[] = [
      i.canChangeEndDate && {
        key: 'extend',
        labelKey: 'iep.ending.extend.open',
        run: () => this.extending.open(null, this.back),
      },
      i.canComplete && {
        key: 'complete',
        labelKey: 'iep.ending.complete.open',
        run: () => this.completing.open(null, this.completed),
      },
      i.canCancel && {
        key: 'cancel',
        labelKey: 'iep.ending.cancel.open',
        run: () => this.cancelling.open(null, this.back),
      },
      i.canDelete && {
        key: 'delete',
        labelKey: 'iep.deletion.open',
        run: () => this.deleting.open(null, this.deleted),
      },
    ];
    return all.filter((action) => action !== false);
  });
  /** What the menu is called that has these alone. */
  readonly menuKey = computed(() => {
    const iep = this.store.iep();
    if (iep?.status !== 'Draft') return 'iep.ending.menu';
    return iep.canDelete ? 'iep.ending.menuOfDraftOrDelete' : 'iep.ending.menuOfDraft';
  });

  hasUnsavedChanges(): boolean {
    return [this.extending, this.cancelling, this.deleting].some((d) => d.hasUnsavedChanges());
  }

  /** Leads to what the step changed. After one that changed nothing the title bar has the focus. */
  private readonly back = (place: string | undefined): void => {
    const to = place ?? (this.store.iep()?.ended ? END_TITLE : null);
    if (to) afterNextRender(() => this.leadTo(to), { injector: this.injector });
  };

  private readonly completed = (result: CompleteResult | undefined): void => {
    this.back(result?.place);
    if (result?.isDone && this.store.iep()?.canStartReDiagnosis) void this.offerReDiagnosis();
  };

  private readonly deleted = (result: DeleteResult | undefined): void => {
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
