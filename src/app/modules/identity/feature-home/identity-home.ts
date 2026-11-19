import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';

@Component({
  selector: 'app-identity-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe],
  template: `
    <app-page-header
      [title]="'identity.title' | transloco"
      [subtitle]="'identity.subtitle' | transloco"
    />
  `,
})
export class IdentityHome {}
