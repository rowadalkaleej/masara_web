import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '@shared';
import { ConversationStatus } from '../data-access/models';

/** Whom a conversation waits for, worded for the side reading it; gold when it waits for that side. */
@Component({
  selector: 'app-conversation-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="waitsForReader() ? 'warning' : 'neutral'">{{
    'conversations.status.' + reader() + '.' + status() | transloco
  }}</app-tag>`,
})
export class ConversationStatusTag {
  readonly status = input.required<ConversationStatus>();
  readonly reader = input.required<'guardian' | 'staff'>();
  protected readonly waitsForReader = computed(
    () =>
      this.status() ===
      (this.reader() === 'guardian' ? 'WaitingForGuardian' : 'WaitingForSupervisor'),
  );
}
