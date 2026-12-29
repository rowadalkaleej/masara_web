import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '@shared';
import { ConversationReader, ConversationStatus } from '../data-access/models';
import { AddressedPipe } from './address';

/** Whom a conversation waits for, worded for the side reading it; gold when it waits for that side. A closed one waits
 * for nobody. */
@Component({
  selector: 'app-conversation-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AddressedPipe, Tag, TranslocoPipe],
  template: `<app-tag [tone]="waitsForReader() ? 'waiting' : 'neutral'">{{
    'conversations.status.' + reader() + '.' + status() | addressed | transloco
  }}</app-tag>`,
  // A long label wraps inside the 8rem status column (design rules §3); the shared tag keeps to one line by itself.
  encapsulation: ViewEncapsulation.None,
  styles: `
    app-conversation-status .tag.tag {
      block-size: auto;
      min-block-size: 24px;
      white-space: normal;
    }
  `,
})
export class ConversationStatusTag {
  readonly status = input.required<ConversationStatus>();
  readonly reader = input.required<ConversationReader>();
  protected readonly waitsForReader = computed(
    () =>
      this.status() ===
      (this.reader() === 'guardian' ? 'WaitingForGuardian' : 'WaitingForSupervisor'),
  );
}
