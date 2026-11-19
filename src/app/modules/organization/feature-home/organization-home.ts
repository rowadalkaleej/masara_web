import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';

@Component({
  selector: 'app-organization-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe],
  template: `
    <app-page-header
      [title]="'organization.title' | transloco"
      [subtitle]="'organization.subtitle' | transloco"
    />
  `,
})
export class OrganizationHome {}
