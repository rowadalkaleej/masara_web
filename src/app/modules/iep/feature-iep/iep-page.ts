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
import { HasUnsavedChanges, LoadFailed, PageHeader } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { NewDrafts } from '../data-access/new-drafts';
import { IepSetUp } from '../feature-set-up/iep-set-up';
import { IepPlan } from './iep-plan';

/**
 * The page of one IEP: the plan itself, or its set-up. A Draft that nobody started opens on the set-up for whoever may
 * change it; its readers see the plan. `/set-up` opens it again later.
 */
@Component({
  selector: 'app-iep-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, LoadFailed, IepSetUp, IepPlan],
  providers: [IepStore, NewDrafts],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    @if (store.iep(); as i) {
      @if (showsSetUp()) {
        <app-iep-set-up [iep]="i" [templateId]="template()" />
      } @else {
        <app-iep-plan [iep]="i" />
      }
    } @else {
      <app-page-header [title]="'iep.title' | transloco" />
      @if (store.error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      } @else if (store.loading()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      } @else {
        <app-load-failed (retry)="store.retry()" />
      }
    }
  `,
})
export class IepPage implements HasUnsavedChanges {
  private readonly drafts = inject(NewDrafts);
  protected readonly store = inject(IepStore);

  readonly id = input.required<string>();
  /** From the route. */
  readonly setUp = input(false);
  /** `?template=`: the page of this template is open in the set-up. */
  readonly template = input<string>();
  private readonly plan = viewChild(IepPlan);
  private readonly setUpScreen = viewChild(IepSetUp);

  protected readonly showsSetUp = computed(() => {
    const iep = this.store.iep();
    return !!iep?.canEdit && (this.setUp() || (iep.status === 'Draft' && !iep.setUpAt));
  });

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
    return !!(this.plan() ?? this.setUpScreen())?.hasUnsavedChanges();
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }
}
