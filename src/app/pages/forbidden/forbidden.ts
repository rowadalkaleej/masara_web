import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';

/** Shown when the active branch's permissions do not allow the page (switch branch or ask for access). */
@Component({
  selector: 'app-forbidden',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PageHeader, TranslocoPipe],
  template: `
    <app-page-header
      [title]="'forbidden.title' | transloco"
      [subtitle]="'forbidden.message' | transloco"
    />
    <a routerLink="/">{{ 'notFound.backHome' | transloco }}</a>
  `,
})
export class Forbidden {}
