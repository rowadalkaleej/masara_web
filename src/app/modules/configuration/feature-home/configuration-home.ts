import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';

@Component({
  selector: 'app-configuration-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe],
  template: `
    <app-page-header
      [title]="'configuration.title' | transloco"
      [subtitle]="'configuration.subtitle' | transloco"
    />
  `,
})
export class ConfigurationHome {}
