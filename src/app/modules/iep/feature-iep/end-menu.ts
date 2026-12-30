import {
  ChangeDetectionStrategy,
  Component,
  EnvironmentInjector,
  afterNextRender,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmService, HasUnsavedChanges, LeadingAction, MenuAction, TitleMenu } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { NewDrafts } from '../data-access/new-drafts';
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
 * step then. On a phone it is the menu "More" of the title bar, and first has what finds no room there: `pages`, and preparing the next IEP.
 */
@Component({
  selector: 'app-end-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TitleMenu],
  template: `
    @if (actions().length) {
      <app-title-menu [labelKey]="menuKey()" [actions]="actions()" />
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
  private readonly store = inject(IepStore);
  private readonly drafts = inject(NewDrafts);
  /** Those that find no room in the title bar of a phone. Null where all of them have it. */
  readonly pages = input<readonly LeadingAction[] | null>(null);
  private readonly menu = viewChild(TitleMenu);

  private readonly extending = new PartDialog<ExtendDialog, null, string>(ExtendDialog);
  private readonly completing = new PartDialog<CompleteDialog, null, CompleteResult>(
    CompleteDialog,
  );
  private readonly cancelling = new PartDialog<CancelDialog, null, string>(CancelDialog);

  private readonly deleting = new PartDialog<DeleteDialog, null, DeleteResult>(DeleteDialog);
  protected readonly actions = computed<MenuAction[]>(() => {
    const i = this.store.iep();
    const more = this.pages();
    if (!i) return [];
    const all: (MenuAction | false)[] = [
      ...(more ?? []),
      !!more &&
        i.canPrepareNext && {
          key: 'next',
          labelKey: 'iep.next.prepare.open',
          isDisabled: this.drafts.making() || this.store.busy(),
          run: () => void this.drafts.prepareNext(i.id, () => this.store.refresh()),
        },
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
  protected readonly menuKey = computed(() => {
    if (this.pages()) return 'common.more';
    const iep = this.store.iep();
    if (iep?.status !== 'Draft') return 'iep.ending.menu';
    return iep.canDelete ? 'iep.ending.menuOfDraftOrDelete' : 'iep.ending.menuOfDraft';
  });

  hasUnsavedChanges(): boolean {
    return [this.extending, this.cancelling, this.deleting].some((d) => d.hasUnsavedChanges());
  }

  /** The item of the menu that opened the dialog is gone, so the focus needs a place. */
  private readonly back = (place: string | undefined): void => {
    const to = place ?? (this.store.iep()?.ended ? END_TITLE : null);
    if (to) afterNextRender(() => this.leadTo(to), { injector: this.injector });
    else this.menu()?.focus();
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
