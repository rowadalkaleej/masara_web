import { EventStreamParser, StreamedEvent } from './event-stream';

describe('EventStreamParser', () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  /** What comes out when the text arrives in pieces of `size` bytes. */
  function parse(text: string, size = Infinity): StreamedEvent[] {
    const parser = new EventStreamParser();
    const all = bytes(text);
    const events: StreamedEvent[] = [];
    for (let i = 0; i < all.length; i += size) {
      events.push(...parser.push(all.slice(i, i + size)));
    }
    return events;
  }

  it('reads the name and the data of an event', () => {
    expect(parse('event: connected\ndata: {"keepAliveSeconds":15}\n\n')).toEqual([
      { name: 'connected', data: '{"keepAliveSeconds":15}' },
    ]);
  });

  it('gives an event only once it is complete', () => {
    const parser = new EventStreamParser();
    expect(parser.push(bytes('event: typing\ndata: {}\n'))).toEqual([]);
    expect(parser.push(bytes('\n'))).toEqual([{ name: 'typing', data: '{}' }]);
    expect(parser.push(bytes('event: presence\ndata: {}'))).toEqual([]);
  });

  it('reads several events that came together', () => {
    expect(parse('event: a\ndata: 1\n\nevent: b\ndata: 2\n\ndata: 3\n\n')).toEqual([
      { name: 'a', data: '1' },
      { name: 'b', data: '2' },
      { name: 'message', data: '3' },
    ]);
  });

  const mixed =
    '\uFEFF: hello\r\nevent: presence\r\ndata: {"name":"هند 👩‍🏫"}\r\n\r\n' +
    'event:typing\ndata:{"a":\ndata: 1}\nid: 4\nretry: 10\n\n' +
    ': nothing\n\nevent: noData\n\nevent: last\rdata:  two spaces\r\r\n';

  it.each([1, 2, 3, 5, 7, 11, Infinity])(
    'reads any line ending, comments and letters of several bytes in pieces of %d bytes',
    (size) => {
      expect(parse(mixed, size)).toEqual([
        { name: 'presence', data: '{"name":"هند 👩‍🏫"}' },
        { name: 'typing', data: '{"a":\n1}' },
        { name: 'last', data: ' two spaces' },
      ]);
    },
  );
});
