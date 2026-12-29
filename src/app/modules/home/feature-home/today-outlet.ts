import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  afterNextRender,
  input,
  inputBinding,
  output,
  outputBinding,
  viewChild,
} from '@angular/core';
import { provideTranslocoScope } from '@jsverse/transloco';
import { loadToday } from '@modules/iep';
import { iepPart } from './iep-part';

/** The Today list of the IEP module, or the session that runs, for who holds sessions. The rest of the page stands when it cannot be loaded. */
@Component({
  selector: 'app-today-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The texts are read again in another language.
  providers: [provideTranslocoScope('iep')],
  template: `<ng-container #place />`,
})
export class TodayOutlet {
  private readonly show = iepPart();

  /** Without it only the session that runs is shown. */
  readonly hasList = input.required<boolean>();
  /** A session runs, and takes the whole page. */
  readonly filled = output<boolean>();
  /** How many sessions are left today. */
  readonly left = output<number>();
  /** What the page shows of these sessions is out of date. */
  readonly changed = output<void>();

  private readonly place = viewChild.required('place', { read: ViewContainerRef });

  constructor() {
    afterNextRender(() => {
      void this.show(this.place(), loadToday, [
        inputBinding('hasList', this.hasList),
        outputBinding<boolean>('filled', (is) => this.filled.emit(is)),
        outputBinding<number>('left', (n) => this.left.emit(n)),
        outputBinding('changed', () => this.changed.emit()),
      ]).catch(() => undefined);
    });
  }
}
