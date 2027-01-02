import { AppDatePipe, TextLangDirective, PersonNamePipe } from '@shared';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { SecurityEventItem } from '../data-access/models';

/** One security event in full: the people, the place, and its details with translated labels. */
@Component({
  selector: 'app-security-event-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    AppDatePipe,
    KeyValuePipe,
    TranslocoPipe,
    MatButton,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'identity.events.types.' + event.type | transloco }}</h2>
    <mat-dialog-content>
      <dl>
        <dt>{{ 'identity.events.when' | transloco }}</dt>
        <dd>
          <bdi dir="ltr">{{ event.occurredAt | appDate: 'datetime-seconds' }}</bdi>
        </dd>
        <dt>{{ 'identity.events.actor' | transloco }}</dt>
        <dd>
          <bdi>{{ (event | personName: 'actor') ?? ('identity.events.system' | transloco) }}</bdi>
        </dd>
        <dt>{{ 'identity.events.target' | transloco }}</dt>
        <dd>
          <bdi>{{ (event | personName: 'target') ?? event.targetEmail ?? '—' }}</bdi>
        </dd>
        <dt>{{ 'identity.events.scope' | transloco }}</dt>
        <dd>{{ event.scopeType ? ('level.' + event.scopeType | transloco) : '—' }}</dd>
        <dt>{{ 'identity.events.ip' | transloco }}</dt>
        <dd>
          <bdi dir="ltr">{{ event.ipAddress ?? '—' }}</bdi>
        </dd>
        <dt>{{ 'identity.events.userAgent' | transloco }}</dt>
        <dd class="small">
          <bdi dir="ltr">{{ event.userAgent ?? '—' }}</bdi>
        </dd>
        @for (entry of event.details ?? {} | keyvalue; track entry.key) {
          <dt>{{ 'identity.events.details.' + entry.key | transloco }}</dt>
          @if (event.type === 'supervisorAppointmentDeclined') {
            <!-- Somebody wrote this reason. Those of the other events are codes. -->
            <dd>
              <bdi>{{ format(entry.value) }}</bdi>
            </dd>
          } @else {
            <dd class="mono">
              <bdi dir="ltr">{{ format(entry.value) }}</bdi>
            </dd>
          }
        }
      </dl>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton mat-dialog-close type="button">{{ 'common.close' | transloco }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 16px;
      margin: 0;
    }
    dt {
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .small {
      font-size: 12px;
    }
  `,
})
export class SecurityEventDetails {
  protected readonly event = inject<SecurityEventItem>(MAT_DIALOG_DATA);

  protected format(value: unknown): string {
    return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
  }
}
