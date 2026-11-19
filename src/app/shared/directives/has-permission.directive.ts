import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { AuthService } from '@core';

/** Renders its content only when the user holds every listed permission: `*appHasPermission="'Identity.Users.Create'"`. */
@Directive({ selector: '[appHasPermission]' })
export class HasPermissionDirective {
  private readonly auth = inject(AuthService);
  private readonly template = inject(TemplateRef<unknown>);
  private readonly container = inject(ViewContainerRef);

  readonly appHasPermission = input.required<string | readonly string[]>();

  constructor() {
    effect(() => {
      const allowed = this.auth.hasPermission(this.appHasPermission());
      this.container.clear();
      if (allowed) {
        this.container.createEmbeddedView(this.template);
      }
    });
  }
}
