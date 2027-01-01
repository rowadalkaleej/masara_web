import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';
import { ReportStore } from '../data-access/report.store';

/** What was typed in fields that went from the page, to copy, until the person puts it away. */
@Component({
  selector: 'app-not-saved-texts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, TranslocoPipe, TextLangDirective],
  template: `
    @if (store.notSaved().length) {
      <section class="card not-saved">
        <h2 class="card-title">{{ 'iep.report.notSaved' | transloco }}</h2>
        @for (t of store.notSaved(); track $index) {
          <p class="muted">
            {{ t.titleKey | transloco }}
            @if (t.about) {
              · <bdi>{{ t.about }}</bdi>
            }
          </p>
          <p class="text">
            <bdi>{{ t.text }}</bdi>
          </p>
        }
        <button matButton="outlined" type="button" (click)="store.notSaved.set([])">
          {{ 'common.close' | transloco }}
        </button>
      </section>
    }
  `,
  styles: `
    .not-saved {
      margin-block-end: 16px;
    }
    p {
      margin: 0;
    }
    .text {
      margin-block-end: 12px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class NotSavedTexts {
  protected readonly store = inject(ReportStore);
}
