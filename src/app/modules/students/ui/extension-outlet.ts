import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Type,
  computed,
  inject,
  input,
  resource,
  viewChild,
} from '@angular/core';
import { loadTexts } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { firstValueFrom } from 'rxjs';

/**
 * Renders a component another module contributes (STUDENT_FILE_TABS, MY_CHILD_CARDS) once its code and its
 * texts have loaded, passing the student's id. Students never imports the contributing module.
 */
@Component({
  selector: 'app-extension-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet],
  template: `
    @if (component.value(); as c) {
      <ng-container *ngComponentOutlet="c; inputs: inputs()" />
    }
  `,
})
export class ExtensionOutlet implements HasUnsavedChanges {
  private readonly transloco = inject(TranslocoService);

  readonly load = input.required<() => Promise<Type<unknown>>>();
  /** The module whose texts it shows. */
  readonly scope = input.required<string>();
  readonly studentId = input.required<string>();
  protected readonly inputs = computed(() => ({ studentId: this.studentId() }));
  protected readonly component = resource({
    params: () => ({ load: this.load(), scope: this.scope() }),
    loader: async ({ params: { load, scope } }) => {
      const [component] = await Promise.all([
        load(),
        firstValueFrom(loadTexts(this.transloco, scope)),
      ]);
      return component;
    },
  });
  private readonly outlet = viewChild(NgComponentOutlet);

  /** What the rendered component says. One that says nothing has nothing to lose. */
  hasUnsavedChanges(): boolean {
    const rendered: Partial<HasUnsavedChanges> | null | undefined =
      this.outlet()?.componentInstance;
    return rendered?.hasUnsavedChanges?.() ?? false;
  }
}
