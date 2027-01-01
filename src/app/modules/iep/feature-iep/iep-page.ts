import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HasUnsavedChanges,
  LoadFailed,
  PageAbove,
  PageHeader,
  Skeleton,
  StudentAbovePipe,
  TitleActions,
} from '@shared';
import { IepStore } from '../data-access/iep.store';
import { NewDrafts } from '../data-access/new-drafts';
import { IepSetUp } from '../feature-set-up/iep-set-up';
import { IepStudentLinePipe, IepStudentNamePipe } from '../ui/iep-ui';
import { EndActions } from './end-actions';
import { IepPlan } from './iep-plan';

/**
 * The page of one IEP: the plan itself, or its set-up. A Draft that nobody started opens on the set-up for whoever may
 * change it; its readers see the plan. `/set-up` opens it again later.
 */
@Component({
  selector: 'app-iep-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    LoadFailed,
    IepSetUp,
    IepPlan,
    Skeleton,
    StudentAbovePipe,
    IepStudentLinePipe,
    IepStudentNamePipe,
    TitleActions,
  ],
  providers: [IepStore, NewDrafts, EndActions],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    @let iep = store.iep();
    <!-- The same title stays while the IEP loads: a second one would be read again. Another one is another element, so that it is read. -->
    @for (key of titleKeys(); track key) {
      <app-page-header
        [title]="key | transloco"
        [subtitle]="iep ? (iep.student | iepStudentLine) : ''"
        [above]="
          iep ? (iep.student.id | studentAbove: (iep.student | iepStudentName) : above()) : []
        "
      >
        <app-title-actions
          actions
          [inBar]="barActions()"
          [inMenu]="canEnd() ? end.actions() : []"
          [inMenuLabelKey]="end.menuKey()"
          [room]="3"
        />
      </app-page-header>
    }
    @if (iep; as i) {
      @if (showsSetUp()) {
        <app-iep-set-up [iep]="i" [templateId]="template()" />
      } @else {
        <app-iep-plan [iep]="i" />
      }
    } @else if (store.error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    } @else if (store.loading()) {
      <app-skeleton kind="form" />
    } @else {
      <app-load-failed (retry)="store.retry()" />
    }
  `,
})
export class IepPage implements HasUnsavedChanges {
  private readonly drafts = inject(NewDrafts);
  protected readonly store = inject(IepStore);
  protected readonly end = inject(EndActions);

  readonly id = input.required<string>();
  /** From the route. */
  readonly setUp = input(false);
  /** `?template=`: the page of this template is open in the set-up. */
  readonly template = input<string>();
  protected readonly plan = viewChild(IepPlan);
  protected readonly setUpScreen = viewChild(IepSetUp);
  /** Of the screen that is shown. */
  protected readonly barActions = computed(
    () => (this.plan() ?? this.setUpScreen())?.actions() ?? [],
  );

  /** Nobody has pressed start yet. */
  private readonly isNew = computed(() => {
    const iep = this.store.iep();
    return iep?.status === 'Draft' && !iep.setUpAt;
  });
  protected readonly showsSetUp = computed(
    () => !!this.store.iep()?.canEdit && (this.setUp() || this.isNew()),
  );

  /** None while the page of a template is open, which has a title of its own. */
  protected readonly titleKeys = computed(() => {
    if (this.setUpScreen()?.opened()) return [];
    // Until the IEP is there only the address says which of the two it is.
    if (!(this.store.iep() ? this.showsSetUp() : this.setUp())) return ['iep.title'];
    return [this.isNew() ? 'iep.setUp.title' : 'iep.setUp.changeTitle'];
  });
  protected readonly above = computed((): PageAbove[] => {
    const iep = this.store.iep();
    if (!iep) return [];
    const list = { labelKey: 'iep.list.title', link: ['/iep/students', iep.student.id] };
    const plan = { labelKey: 'iep.title', link: ['/iep/ieps', iep.id] };
    return this.showsSetUp() ? [list, plan] : [list];
  });
  /** A Draft that was made by mistake is not started first. After the start the set-up is only for the Age range and the template. */
  protected readonly canEnd = computed(() => !this.showsSetUp() || this.isNew());

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.drafts.refusal.set(null);
        this.store.open(id);
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.end.hasUnsavedChanges() || !!this.plan()?.hasUnsavedChanges();
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }
}
