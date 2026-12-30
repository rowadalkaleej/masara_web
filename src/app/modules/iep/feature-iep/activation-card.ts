import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LoadFailed, SectionTitle } from '@shared';
import { Iep } from '../data-access/models';
import { IepLink } from '../ui/iep-link';
import { IEP_STYLES } from '../ui/iep-ui';
import { ActivateDialog } from './activate-dialog';
import { ActivationStanding } from './activation-standing';
import { PartDialog } from './iep-dialog';
import { placeLeader } from './place-list';

/** Whether a Draft can be activated, and the button that opens its activation. What it still needs is said once, in `ActivationNeeds`. Only for who may activate it. */
@Component({
  selector: 'app-activation-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, IepLink, LoadFailed, MatButton, SectionTitle],
  template: `
    @if (iep().canActivate) {
      <section class="card">
        <div class="title">
          <h2 class="card-title" [appSectionTitle]="'iep.activation.title' | transloco">
            {{ 'iep.activation.title' | transloco }}
          </h2>
          <button matButton="filled" type="button" (click)="open()">
            {{ 'iep.activation.open' | transloco }}
          </button>
        </div>
        @if (standing.value(); as s) {
          @if (s.missing.length) {
            <p>{{ 'iep.activation.listedAbove' | transloco }}</p>
          } @else {
            <p>{{ 'iep.activation.ready' | transloco }}</p>
          }
          @if (s.ends; as ends) {
            <p class="ends">
              {{ 'iep.activation.ends.onTheCard' | transloco }}
              <app-iep-link [iep]="ends" />
            </p>
          }
        } @else if (standing.failed()) {
          <app-load-failed (retry)="standing.retry()" />
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      </section>
    }
  `,
  styles: [IEP_STYLES, 'p { margin: 0; } .ends { margin-block-start: 8px; }'],
})
export class ActivationCard implements HasUnsavedChanges {
  protected readonly leadTo = placeLeader();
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
}
