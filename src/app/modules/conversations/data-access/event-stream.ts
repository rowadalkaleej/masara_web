export interface StreamedEvent {
  name: string;
  data: string;
}

/**
 * Reads a `text/event-stream` as it arrives. The pieces of a response end anywhere: in the middle of an event, of a line
 * ending or of a letter.
 */
export class EventStreamParser {
  private readonly decoder = new TextDecoder();
  /** The start of a line whose end has not come yet. */
  private rest = '';
  /** The last piece ended with a CR, so an LF that comes next belongs to it. */
  private afterCr = false;
  private name = '';
  private data: string[] = [];

  /** The events this piece completes. */
  push(piece: Uint8Array): StreamedEvent[] {
    let text = this.decoder.decode(piece, { stream: true });
    if (!text) return [];
    if (this.afterCr && text.startsWith('\n')) text = text.slice(1);
    this.afterCr = text ? text.endsWith('\r') : false;

    const lines = (this.rest + text).split(/\r\n|\r|\n/);
    this.rest = lines.pop()!;
    return lines.map((line) => this.readLine(line)).filter((event) => event !== null);
  }

  /** The event that ends with this line, if one does. */
  private readLine(line: string): StreamedEvent | null {
    if (!line) return this.takeEvent();
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
    // The other fields, and comments (no name before the colon), mean nothing here.
    if (field === 'event') this.name = value;
    if (field === 'data') this.data.push(value);
    return null;
  }

  private takeEvent(): StreamedEvent | null {
    const event = { name: this.name || 'message', data: this.data.join('\n') };
    const isEmpty = !this.data.length;
    this.name = '';
    this.data = [];
    return isEmpty ? null : event;
  }
}
