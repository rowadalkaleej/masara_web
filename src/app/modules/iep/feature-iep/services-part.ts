import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnDestroy,
  inject,
  input,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { AddServicesData, AddServicesDialog } from './add-services-dialog';
import { IEP_DIALOG } from './iep-dialog';
import { SessionServiceItem } from './session-service-item';
import { SupportServiceItem } from './support-service-item';

/**
 * The services of the IEP: the session services with the warning about who has none, the support services, and apart from both
 * what was only suggested. Whoever may edit the IEP adds some, and a care team member suggests a support service.
 */
@Component({
  selector: 'app-services-part',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, IepPersonPipe, MatButton, SessionServiceItem, SupportServiceItem],
  template: `
    @let i = iep();
    @let s = i.services;
    <section class="card session">
      <div class="title">
        <h2 class="card-title">{{ 'iep.services.session.title' | transloco }}</h2>
        @if (i.canEdit) {
          <button matButton="outlined" type="button" (click)="add()">
            {{ 'iep.services.add.open' | transloco }}
          </button>
        }
      </div>
      @if (i.canEdit) {
        <p class="muted">{{ 'iep.services.noRemoving.' + i.status | transloco }}</p>
      }
      @if (s.responsibleWithoutService.length) {
        <div class="alert alert-warning">
          <div>
            <p>{{ 'iep.services.warning.text' | transloco }}</p>
            <ul>
              @for (person of s.responsibleWithoutService; track person.id) {
                <li>
                  {{ person | iepPerson }}
                  @if (i.canEdit) {
                    <button matButton="outlined" type="button" (click)="add(person.id)">
                      {{ 'iep.services.warning.add' | transloco }}
                      <span class="cdk-visually-hidden">{{ person | iepPerson }}</span>
                    </button>
                  }
                </li>
              }
            </ul>
          </div>
        </div>
      }
      @for (service of s.sessionServices; track service.id) {
        <app-session-service-item
          [service]="service"
          [canEdit]="i.canEdit"
          [members]="i.careTeam"
        />
      } @empty {
        <p class="muted">{{ 'iep.services.session.empty' | transloco }}</p>
      }
    </section>

    <section class="card support">
      <h2 class="card-title">{{ 'iep.services.support.title' | transloco }}</h2>
      @for (service of s.supportServices; track service.id) {
        <app-support-service-item [service]="service" [canEdit]="i.canEdit" />
      } @empty {
        <p class="muted">{{ 'iep.services.support.empty' | transloco }}</p>
      }
    </section>

    <!-- A Supervisor adds one instead of suggesting it. -->
    @let suggests = s.canSuggest && !i.canEdit;
    @if (suggests || s.suggestedSupportServices.length) {
      <section class="card suggested">
        <div class="title">
          <h2 class="card-title">{{ 'iep.services.suggestions.title' | transloco }}</h2>
          @if (suggests) {
            <button matButton="outlined" type="button" (click)="suggest()">
              {{ 'iep.services.suggest.open' | transloco }}
            </button>
          }
        </div>
        <p class="muted">{{ 'iep.services.suggestions.hint' | transloco }}</p>
        @for (service of s.suggestedSupportServices; track service.id) {
          <app-support-service-item
            [service]="service"
            [canEdit]="i.canEdit"
            [isSuggestion]="true"
          />
        }
      </section>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      ul {
        display: grid;
        gap: 8px;
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
      }
    `,
  ],
})
export class ServicesPart implements HasUnsavedChanges, OnDestroy {
  private readonly dialog = inject(MatDialog);
  /** So that the dialog gets the store of the page. */
  private readonly injector = inject(Injector);
  private adding?: MatDialogRef<AddServicesDialog>;

  readonly iep = input.required<Iep>();

  private readonly sessions = viewChildren(SessionServiceItem);
  private readonly support = viewChildren(SupportServiceItem);

  hasUnsavedChanges(): boolean {
    return [this.adding?.componentInstance, ...this.sessions(), ...this.support()].some((part) =>
      part?.hasUnsavedChanges(),
    );
  }

  ngOnDestroy(): void {
    this.adding?.close();
  }

  /** @param providerId Who gives the new session service, when somebody is without one. */
  protected add(providerId: string | null = null): void {
    this.open({ suggests: false, providerId });
  }

  protected suggest(): void {
    this.open({ suggests: true, providerId: null });
  }

  private open(data: AddServicesData): void {
    const opened = this.dialog.open<AddServicesDialog, AddServicesData>(AddServicesDialog, {
      ...IEP_DIALOG,
      injector: this.injector,
      // The guard of the page asks first when something was ticked in it.
      closeOnNavigation: false,
      data,
    });
    this.adding = opened;
    opened.afterClosed().subscribe(() => (this.adding = undefined));
  }
}
