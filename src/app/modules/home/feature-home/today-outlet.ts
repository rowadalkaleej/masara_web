import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewContainerRef,
  afterNextRender,
  inject,
  input,
  inputBinding,
  output,
  outputBinding,
  viewChild,
} from '@angular/core';
import { loadTexts } from '@core';
import { TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { loadToday } from '@modules/iep';
import { firstValueFrom } from 'rxjs';

/**
 * The Today list of the IEP module, or the session that runs, once its code and its texts have loaded: only who holds sessions needs them. The
 * rest of the page does not wait for it, and stands when it cannot be loaded.
 */
@Component({
  selector: 'app-today-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The texts are read again in another language.
  providers: [provideTranslocoScope('iep')],
  template: `<ng-container #place />`,
})
export class TodayOutlet {
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);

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
    afterNextRender(() => void this.load().catch(() => undefined));
  }

  private async load(): Promise<void> {
    const [today] = await Promise.all([
      loadToday(),
      firstValueFrom(loadTexts(this.transloco, 'iep')),
    ]);
    if (this.destroyRef.destroyed) return;
    this.place().createComponent(today, {
      bindings: [
        inputBinding('hasList', this.hasList),
        outputBinding<boolean>('filled', (is) => this.filled.emit(is)),
        outputBinding<number>('left', (n) => this.left.emit(n)),
        outputBinding('changed', () => this.changed.emit()),
      ],
    });
  }
}
