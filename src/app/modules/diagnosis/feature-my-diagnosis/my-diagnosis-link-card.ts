import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';

/**
 * On a child's page in the parent area: the way to the page of their diagnosis. Shown outside this module's routes, so it
 * provides its own translations.
 */
@Component({
  selector: 'app-my-diagnosis-link-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatButton],
  providers: [provideTranslocoScope('diagnosis')],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.title' | transloco }}</h2>
      <p>{{ 'diagnosis.myDiagnosis.linkIntro' | transloco }}</p>
      <a matButton="outlined" [routerLink]="['/my-children', studentId(), 'diagnosis']">
        {{ 'diagnosis.myDiagnosis.open' | transloco }}
      </a>
    </section>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
  `,
})
export class MyDiagnosisLinkCard {
  readonly studentId = input.required<string>();
}
