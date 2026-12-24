import { ConversationReader, ConversationStatus } from '../data-access/models';
import { render } from '../testing';
import { ConversationStatusTag } from './conversation-status';

describe('ConversationStatusTag', () => {
  async function tagOf(status: ConversationStatus, reader: ConversationReader) {
    const { el } = await render(ConversationStatusTag, { api: {}, inputs: { status, reader } });
    return el.querySelector('.tag')!;
  }

  it.each(['guardian', 'staff'] as const)(
    'words Closed for the %s, in grey because it waits for nobody',
    async (reader) => {
      const tag = await tagOf('Closed', reader);
      expect(tag.textContent).toBe(`conversations.status.${reader}.Closed`);
      expect(tag.classList).toContain('tag-neutral');
    },
  );

  it.each([
    ['WaitingForSupervisor', 'staff'],
    ['WaitingForGuardian', 'guardian'],
  ] as const)('is gold for %s to the %s, whom it waits for', async (status, reader) => {
    expect((await tagOf(status, reader)).classList).toContain('tag-warning');
  });
});
