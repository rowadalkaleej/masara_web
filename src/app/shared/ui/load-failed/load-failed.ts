import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';

/** Shown in place of content that could not be loaded, so that it never looks empty, with a way to try again. */
@Component({
  selector: 'app-load-failed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, TranslocoPipe],
  template: `
    <div class="alert alert-danger" role="alert">{{ textKey() | transloco }}</div>
    <button matButton="outlined" type="button" (click)="retry.emit()">
      {{ 'common.retry' | transloco }}
    </button>
  `,
})
export class LoadFailed {
  /** When the place does not say what is missing. */
  readonly textKey = input('common.loadFailed');
  readonly retry = output<void>();
}
