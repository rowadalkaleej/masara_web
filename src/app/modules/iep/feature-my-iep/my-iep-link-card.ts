import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';

/**
 * On a child's page in the parent area: the ways to the page of their IEP and to their week. Shown outside this module's routes, so it
 * provides its own translations. It is there for every child, and says nothing about whether there is an IEP.
 */
@Component({
  selector: 'app-my-iep-link-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatButton],
  providers: [provideTranslocoScope('iep')],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'iep.title' | transloco }}</h2>
      <p>{{ 'iep.myIep.linkIntro' | transloco }}</p>
      <div class="links">
        <a matButton="outlined" [routerLink]="['/my-children', studentId(), 'iep']">
          {{ 'iep.myIep.open' | transloco }}
        </a>
        <a matButton="outlined" [routerLink]="['/my-children', studentId(), 'week']">
          {{ 'iep.myChildWeek.open' | transloco }}
        </a>
      </div>
    </section>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class MyIepLinkCard {
  readonly studentId = input.required<string>();
}
