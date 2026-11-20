import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { SecurityEvents } from '../ui/security-events';

/** Security Activity (BR-IAM-006): sign-ins, password and access changes in the caller's scope. */
@Component({
  selector: 'app-security-activity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, SecurityEvents],
  template: `
    <app-page-header
      [title]="'identity.events.title' | transloco"
      [subtitle]="'identity.events.subtitle' | transloco"
    />
    <app-security-events />
  `,
})
export class SecurityActivity {}
