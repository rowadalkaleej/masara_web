import { of, throwError } from 'rxjs';
import { ConversationAttachment } from '../data-access/models';
import { buttonIn, conversation, photo, render, report, stubObjectUrls } from '../testing';
import { ConversationPage } from './conversation';

const voice: ConversationAttachment = {
  ...photo,
  id: 'a3',
  fileName: 'voice.mp3',
  contentType: 'audio/mpeg',
  kind: 'Audio',
};
const film: ConversationAttachment = {
  ...photo,
  id: 'a4',
  fileName: 'film.mp4',
  contentType: 'video/mp4',
  kind: 'Video',
};

const PLAY = 'conversations.files.play';
const DOWNLOAD = 'conversations.files.download';

describe('The files of a message', () => {
  async function open(attachments: ConversationAttachment[], attachment = vi.fn(() => of(blob))) {
    const urls = stubObjectUrls();
    const [first, second] = conversation.messages;
    const screen = await render(ConversationPage, {
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({ ...conversation, messages: [{ ...first, text: '', attachments }, second] }),
        attachment,
      },
    });
    return { ...screen, urls, attachment };
  }
  const blob = new Blob(['x']);

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
    vi.restoreAllMocks();
  });

  it('shows an image as a thumbnail that opens, loaded through the API', async () => {
    const { el, press, attachment, urls } = await open([photo]);
    expect(attachment).toHaveBeenCalledExactlyOnceWith('c1', 'a1');
    expect(el.querySelector('img')!.getAttribute('src')).toBe('blob:1');
    // The message has no text of its own.
    expect(el.querySelector('ol .text')?.textContent).not.toBe('');

    await press('conversations.files.open');
    const dialog = document.querySelector('mat-dialog-container')!;
    expect(dialog.querySelector('img')!.getAttribute('src')).toBe('blob:1');
    expect(dialog.textContent).toContain('homework.png');
    expect(urls.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['audio', voice],
    ['video', film],
  ] as const)('plays %s in a player, loading it only when asked', async (tag, file) => {
    const { el, press, attachment } = await open([file]);
    expect(el.textContent).toContain(file.fileName);
    expect(attachment).not.toHaveBeenCalled();
    expect(el.querySelector(tag)).toBeNull();

    await press(PLAY);
    expect(attachment).toHaveBeenCalledExactlyOnceWith('c1', file.id);
    const player = el.querySelector(tag)!;
    expect(player.getAttribute('src')).toBe('blob:1');
    expect(player.hasAttribute('controls')).toBe(true);
    expect(buttonIn(el, PLAY)).toBeUndefined();
  });

  it('offers the download when the browser cannot play the file', async () => {
    const { el, press, settle } = await open([film]);
    await press(PLAY);
    el.querySelector('video')!.dispatchEvent(new Event('error'));
    await settle();
    expect(el.querySelector('video')).toBeNull();
    expect(el.textContent).toContain('conversations.files.unplayable');
    expect(buttonIn(el, DOWNLOAD)).toBeDefined();
  });

  it('downloads a PDF under its own name, with its size shown', async () => {
    const saved: (string | null)[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.getAttribute('href'), this.download);
    });
    const { el, press, attachment } = await open([report]);
    expect(el.textContent).toContain('report.pdf');
    expect(el.textContent).toContain('conversations.files.size.kb');
    // The API needs the token, so no link leads to it.
    expect(el.querySelector('a[href*="attachments"]')).toBeNull();

    await press(DOWNLOAD);
    expect(attachment).toHaveBeenCalledExactlyOnceWith('c1', 'a2');
    expect(saved).toEqual(['blob:1', 'report.pdf']);
  });

  it('says when a file cannot be loaded and tries again', async () => {
    const failing = vi
      .fn(() => of(blob))
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })));
    const { el, press } = await open([photo], failing);
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('conversations.files.failed');

    await press('conversations.retry');
    expect(el.querySelector('img')).not.toBeNull();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('says when a file is no longer there', async () => {
    const { el } = await open(
      [photo],
      vi.fn(() => throwError(() => ({ status: 404, code: 'unexpected', title: '' }))),
    );
    expect(el.textContent).toContain('conversations.errors.attachments.not_found');
  });

  it('keeps a loaded file across a refresh and releases it when the page is left', async () => {
    const { fixture, press, attachment, urls } = await open([photo]);
    await press('conversations.conversation.refresh');
    expect(attachment).toHaveBeenCalledTimes(1);
    expect(urls.revoke).not.toHaveBeenCalled();

    fixture.destroy();
    expect(urls.revoke).toHaveBeenCalledExactlyOnceWith('blob:1');
  });
});
