import { ChangeDetectionStrategy, Component, input, viewChildren } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, SectionTitle, TextLangDirective } from '@shared';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { AddServicesData, AddServicesDialog } from './add-services-dialog';
import { PartDialog } from './iep-dialog';
import { SESSION_SERVICES_TITLE } from './iep-titles';
import { SessionServiceItem } from './session-service-item';
import { SupportServiceItem } from './support-service-item';

/**
 * The services of the IEP: the session services with the warning about who has none, the support services, and apart from both
 * what was only suggested. Whoever may edit the IEP adds some, and a care team member suggests a support service.
 */
@Component({
  selector: 'app-services-part',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepNonePipe,
    IepPersonPipe,
    MatButton,
    SessionServiceItem,
    SupportServiceItem,
    SectionTitle,
    TextLangDirective,
  ],
  template: `
    @let i = iep();
    @let s = i.services;
    <section class="card session">
      <div class="title">
        <h2
          #sessionTitle
          class="card-title"
          tabindex="-1"
          [id]="sessionTitleId"
          [appSectionTitle]="'iep.services.session.title' | transloco"
        >
          {{ 'iep.services.session.title' | transloco }}
        </h2>
        @if (i.canEdit) {
          <button matButton="outlined" type="button" (click)="add()">
            {{ 'iep.services.add.open' | transloco }}
          </button>
        }
      </div>
      @if (i.canEdit) {
        <p class="muted">{{ 'iep.services.addedByMistake.' + i.status | transloco }}</p>
      }
      @if (!i.ended && s.responsibleWithoutService.length) {
        <div class="alert alert-warning">
          <div>
            <p>{{ 'iep.services.warning.text' | transloco }}</p>
            <ul>
              @for (person of s.responsibleWithoutService; track person.id) {
                <li>
                  <bdi>{{ person | iepPerson }}</bdi>&ngsp;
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
          [canRemove]="s.canRemove"
          [members]="i.careTeam"
          (removed)="sessionTitle.focus()"
        />
      } @empty {
        <p class="muted">{{ 'iep.services.session.empty' | iepNone | transloco }}</p>
      }
    </section>

    <section class="card support">
      <h2
        #supportTitle
        class="card-title"
        tabindex="-1"
        [appSectionTitle]="'iep.services.support.title' | transloco"
      >
        {{ 'iep.services.support.title' | transloco }}
      </h2>
      @for (service of s.supportServices; track service.id) {
        <app-support-service-item
          [service]="service"
          [canEdit]="i.canEdit"
          [canRemove]="s.canRemove"
          (removed)="supportTitle.focus()"
        />
      } @empty {
        <p class="muted">{{ 'iep.services.support.empty' | iepNone | transloco }}</p>
      }
    </section>

    <!-- A Supervisor adds one instead of suggesting it. -->
    @let suggests = s.canSuggest && !i.canEdit;
    @if (suggests || s.suggestedSupportServices.length) {
      <section class="card suggested">
        <div class="title">
          <h2 class="card-title" [appSectionTitle]="'iep.services.suggestions.title' | transloco">
            {{ 'iep.services.suggestions.title' | transloco }}
          </h2>
          @if (suggests) {
            <button matButton="outlined" type="button" (click)="suggest()">
              {{ 'iep.services.suggest.open' | transloco }}
            </button>
          }
        </div>
        <p class="muted">
          {{ (i.ended ? 'iep.ended.suggestions' : 'iep.services.suggestions.hint') | transloco }}
        </p>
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
export class ServicesPart implements HasUnsavedChanges {
  private readonly adding = new PartDialog<AddServicesDialog, AddServicesData>(AddServicesDialog);

  readonly iep = input.required<Iep>();
  protected readonly sessionTitleId = SESSION_SERVICES_TITLE;

  private readonly sessions = viewChildren(SessionServiceItem);
  private readonly support = viewChildren(SupportServiceItem);

  hasUnsavedChanges(): boolean {
    return [this.adding, ...this.sessions(), ...this.support()].some((part) =>
      part.hasUnsavedChanges(),
    );
  }

  /** @param providerId Who gives the new session service, when somebody is without one. */
  protected add(providerId: string | null = null): void {
    this.adding.open({ suggests: false, providerId });
  }

  protected suggest(): void {
    this.adding.open({ suggests: true, providerId: null });
  }
}
