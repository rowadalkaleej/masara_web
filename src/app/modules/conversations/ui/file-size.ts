import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MB } from '../data-access/models';

/** A file's size in KB, or in MB from 1 MB. */
@Component({
  selector: 'app-file-size',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `{{ 'conversations.files.size.' + size().unit | transloco: { n: size().n } }}`,
  styles: `
    :host {
      font-size: 12px;
      white-space: nowrap;
      color: var(--color-text-muted);
    }
  `,
})
export class FileSize {
  readonly bytes = input.required<number>();

  protected readonly size = computed(() => {
    const bytes = this.bytes();
    return bytes < MB
      ? { unit: 'kb', n: Math.max(1, Math.floor(bytes / 1024)) }
      : { unit: 'mb', n: Math.round((bytes / MB) * 10) / 10 };
  });
}
