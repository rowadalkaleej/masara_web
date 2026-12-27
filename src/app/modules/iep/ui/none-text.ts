import { Pipe, PipeTransform, inject } from '@angular/core';
import { IepStore } from '../data-access/iep.store';

/**
 * `{{ 'iep.placement.none' | iepNone | transloco }}`: the text of a part that nobody filled in. On an IEP that ended, nothing is
 * "not there yet", and nobody is asked for it any more.
 */
@Pipe({ name: 'iepNone', pure: false })
export class IepNonePipe implements PipeTransform {
  private readonly store = inject(IepStore);
  transform(textKey: string): string {
    return this.store.iep()?.ended ? 'iep.ended.nothing' : textKey;
  }
}
