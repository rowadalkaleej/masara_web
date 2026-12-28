import { Injectable, Pipe, PipeTransform, inject } from '@angular/core';

/** The texts that speak to the reader, each with a form for the parents together under `conversations.together`. */
const TOGETHER = new Set(
  [
    'status.guardian.WaitingForGuardian',
    'conversation.reply',
    'conversation.failed',
    'conversation.studentLeft',
    'message.deleteTitle',
    'message.deleteMessage',
    'message.deleteDone',
    'message.editDone',
    'message.changedMeanwhile',
    'message.editLost.Deleted',
    'message.editLost.Hidden',
    'files.unplayable',
    'errors.conversations.read_only',
    'errors.questions.branch_inactive',
  ].map((key) => `conversations.${key}`),
);

/**
 * How a conversation speaks to its reader. The letter of a progress report speaks to the parents together, which Arabic has forms for,
 * and so does its discussion. Every other conversation speaks to one person. Provided by the page of a conversation.
 */
@Injectable()
export class Address {
  isTogether: () => boolean = () => false;

  key(key: string): string {
    return this.isTogether() && TOGETHER.has(key)
      ? key.replace('conversations.', 'conversations.together.')
      : key;
  }
}

/** `{{ 'conversations.conversation.reply' | addressed | transloco }}`. Without an `Address` around it the text is as it is. */
@Pipe({ name: 'addressed', pure: false })
export class AddressedPipe implements PipeTransform {
  private readonly address = inject(Address, { optional: true });
  transform(key: string): string {
    return this.address?.key(key) ?? key;
  }
}
