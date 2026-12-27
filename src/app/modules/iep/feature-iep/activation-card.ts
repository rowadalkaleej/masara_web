import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LoadFailed } from '@shared';
import { Iep } from '../data-access/models';
import { IEP_STYLES, leadTo } from '../ui/iep-ui';
import { ActivateDialog } from './activate-dialog';
import { ActivationObstacles, ActivationStanding } from './activation-standing';
import { PartDialog } from './iep-dialog';

/** What a Draft still needs, and the button that opens its activation. Only for who may activate it. */
@Component({
  selector: 'app-activation-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, ActivationObstacles, LoadFailed, MatButton],
  providers: [ActivationStanding],
  template: `
    @if (iep().canActivate) {
      <section class="card">
        <div class="title">
          <h2 class="card-title">{{ 'iep.activation.title' | transloco }}</h2>
          <button matButton="filled" type="button" (click)="open()">
            {{ 'iep.activation.open' | transloco }}
          </button>
        </div>
        @if (standing.value(); as s) {
          @if (s.missing.length || s.activeIepId) {
            <app-activation-obstacles [standing]="s" (lead)="leadTo($event)" />
          } @else {
            <p>{{ 'iep.activation.ready' | transloco }}</p>
          }
        } @else if (standing.failed()) {
          <app-load-failed (retry)="standing.retry()" />
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      </section>
    }
  `,
  styles: [IEP_STYLES, 'p { margin: 0; }'],
})
export class ActivationCard implements HasUnsavedChanges {
  private readonly document = inject(DOCUMENT);
  protected readonly standing = inject(ActivationStanding);
  private readonly dialog = new PartDialog<ActivateDialog, null, string>(ActivateDialog);

  readonly iep = input.required<Iep>();

  hasUnsavedChanges(): boolean {
    return this.dialog.hasUnsavedChanges();
  }

  protected open(): void {
    this.dialog.open(null, (place) => {
      if (place) this.leadTo(place);
    });
  }

  protected leadTo(place: string): void {
    leadTo(this.document.getElementById(place));
  }
}
