import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  afterNextRender,
  input,
  inputBinding,
  output,
  outputBinding,
  signal,
  viewChild,
} from '@angular/core';
import { provideTranslocoScope } from '@jsverse/transloco';
import { loadOverview } from '@modules/iep';
import { LoadFailed } from '@shared';
import { iepPart } from './iep-part';

/** What the home page takes from the overview. */
export interface OverviewRead {
  branchId: string;
  waitingForDecision: number;
}

/** The branch overview of the IEP module, the main part of the page of a Supervisor. */
@Component({
  selector: 'app-overview-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed],
  // The texts are read again in another language.
  providers: [provideTranslocoScope('iep')],
  template: `
    <ng-container #place />
    @if (failed()) {
      <app-load-failed (retry)="load()" />
    }
  `,
})
export class OverviewOutlet {
  private readonly show = iepPart();

  readonly branchId = input.required<string>();
  /** It was read, also when it was read again. */
  readonly opened = output<OverviewRead>();
  /** A decision was taken in it. */
  readonly changed = output<void>();

  protected readonly failed = signal(false);
  private readonly place = viewChild.required('place', { read: ViewContainerRef });

  constructor() {
    afterNextRender(() => this.load());
  }

  protected load(): void {
    this.failed.set(false);
    this.show(this.place(), loadOverview, [
      inputBinding('branchId', this.branchId),
      outputBinding<OverviewRead>('opened', (overview) => this.opened.emit(overview)),
      outputBinding('changed', () => this.changed.emit()),
    ]).catch(() => this.failed.set(true));
  }
}
