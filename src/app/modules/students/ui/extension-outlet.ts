import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, Type, computed, input, resource } from '@angular/core';

/**
 * Renders a component another module contributes (STUDENT_FILE_TABS, MY_CHILD_CARDS) once its code has loaded,
 * passing the student's id. Students never imports the contributing module.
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
export class ExtensionOutlet {
  readonly load = input.required<() => Promise<Type<unknown>>>();
  readonly studentId = input.required<string>();
  protected readonly inputs = computed(() => ({ studentId: this.studentId() }));
  protected readonly component = resource({
    params: () => this.load(),
    loader: ({ params }) => params(),
  });
}
