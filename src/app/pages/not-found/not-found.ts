import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';

@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PageHeader, TranslocoPipe],
  template: `
    <app-page-header [title]="'notFound.title' | transloco" />
    <a routerLink="/">{{ 'notFound.backHome' | transloco }}</a>
  `,
})
export class NotFound {}
