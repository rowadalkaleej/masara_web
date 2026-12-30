import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { UserAccessTab } from './user-access';

/**
 * A user's roles alone, for someone who appoints Supervisors but may not view user details. The API gives
 * them no name here, so the users list passes it in the navigation state; opened any other way, the page
 * has a general title.
 */
@Component({
  selector: 'app-user-access-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, UserAccessTab],
  template: `
    @let general = 'identity.access.title' | transloco;
    <app-page-header
      [title]="name || general"
      [subtitle]="name ? general : undefined"
      [above]="[{ labelKey: 'nav.users', link: '/identity/users' }]"
    />
    <app-user-access [userId]="userId()" />
  `,
})
export class UserAccessPage {
  readonly userId = input.required<string>();

  protected readonly name = (inject(Location).getState() as { name?: string } | null)?.name;
}
