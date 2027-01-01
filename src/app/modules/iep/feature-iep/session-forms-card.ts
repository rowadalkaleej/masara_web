import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  LocalNamePipe,
  SectionTitle,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IepSessionForm } from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { AddSessionFormsDialog } from './add-session-forms-dialog';
import { EntryRemoval } from './entry-removal';
import { PartDialog } from './iep-dialog';

/** The session forms that the sessions of the IEP will ask: those the system attached, and those that a Supervisor added. */
@Component({
  selector: 'app-session-forms-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    IepPersonPipe,
    LocalNamePipe,
    MatButton,
    SectionTitle,
    IepNonePipe,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2
          #heading
          class="card-title"
          tabindex="-1"
          [appSectionTitle]="'iep.sessionForms.title' | transloco"
        >
          {{ 'iep.sessionForms.title' | transloco }}
        </h2>
        @if (canEdit()) {
          <button matButton="outlined" type="button" (click)="adding.open(null)">
            {{ 'iep.sessionForms.add.open' | transloco }}
          </button>
        }
      </div>
      @if (!store.iep()?.ended) {
        <p class="muted">{{ 'iep.sessionForms.hint' | transloco }}</p>
      }
      @if (removal.error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <ul>
        @for (f of forms(); track f.id) {
          <li>
            <div class="form-name">
              <strong
                ><bdi>{{ f.sessionForm | localName }}</bdi></strong
              >
              <div class="muted">
                @if (f.addedBy) {
                  {{ 'iep.sessionForms.addedBy' | transloco }}
                  <bdi>{{ f.addedBy | iepPerson }}</bdi> ·
                  <bdi>{{ f.addedAt | appDate }}</bdi>
                } @else {
                  {{ 'iep.sessionForms.bySystem' | transloco }}
                }
              </div>
            </div>
            @if (canEdit()) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="store.busy()"
                (click)="remove(f, heading)"
              >
                {{ 'common.remove' | transloco }}
                <span class="cdk-visually-hidden">{{ f.sessionForm | localName }}</span>
              </button>
            }
          </li>
        } @empty {
          <li class="muted">{{ 'iep.sessionForms.empty' | iepNone | transloco }}</li>
        }
      </ul>
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 12px;
        padding-block: 8px;
      }
      li + li {
        border-block-start: 1px solid var(--color-border);
      }
      .form-name {
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class SessionFormsCard {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);
  protected readonly adding = new PartDialog<AddSessionFormsDialog, null>(AddSessionFormsDialog);

  readonly forms = input.required<readonly IepSessionForm[]>();
  readonly canEdit = input.required<boolean>();

  protected readonly removal = new EntryRemoval();

  /** @param heading Takes the focus, because the button goes. */
  protected remove({ id, sessionForm }: IepSessionForm, heading: HTMLElement): void {
    void this.removal.ask(
      sessionForm,
      'iep.sessionForms.remove',
      (iep) => this.api.removeSessionForm(iep, id),
      {
        done: () => heading.focus(),
        // The message stands above the list, whether or not the form is still in it.
        stillShown: () => true,
      },
    );
  }
}
