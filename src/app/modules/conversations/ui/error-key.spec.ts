import { MB } from '../data-access/models';
import { messageErrorKey } from './error-key';

describe('messageErrorKey', () => {
  it('gives the size limit in MB when the API says it', () => {
    expect(messageErrorKey('conversations.attachments.too_large', { maxBytes: 10 * MB })).toEqual({
      key: 'conversations.errors.attachments.too_large',
      params: { maxMb: 10 },
    });
  });

  it('names no size when the API does not, rather than another number', () => {
    expect(messageErrorKey('conversations.attachments.too_large')).toEqual({
      key: 'conversations.errors.attachments.too_large_for_kind',
      params: {},
    });
  });

  it('gives the number of files for too many of them', () => {
    expect(messageErrorKey('conversations.attachments.too_many')).toEqual({
      key: 'conversations.errors.attachments.too_many',
      params: { maxFiles: 5 },
    });
  });

  it.each(['conversations.closing_not_allowed', 'response_time.not_allowed'])(
    'has its own message for %s',
    (code) => {
      expect(messageErrorKey(`conversations.${code}`)).toEqual({
        key: `conversations.errors.${code}`,
        params: {},
      });
    },
  );

  it('leaves the codes of others alone', () => {
    expect(messageErrorKey('conversations.conversations.not_found')).toBeNull();
    expect(messageErrorKey('validation.required')).toBeNull();
  });
});
