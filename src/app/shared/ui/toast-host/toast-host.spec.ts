import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { LanguageService, NotificationService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ToastHost } from './toast-host';

describe('the messages at the top of the page', () => {
  function open() {
    TestBed.configureTestingModule({
      imports: [
        ToastHost,
        TranslocoTestingModule.forRoot({
          langs: { en: { not: { saved: 'Not saved: {{name}}' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
    });
    const fixture = TestBed.createComponent(ToastHost);
    const settle = () => fixture.whenStable();
    const texts = () =>
      [...document.querySelectorAll('[matSnackBarLabel]')].map((l) => l.textContent.trim());
    const close = () =>
      document.querySelector<HTMLElement>('mat-snack-bar-container button')!.click();
    return {
      notify: TestBed.inject(NotificationService),
      settle,
      /** These show, each once the one before it is closed, and nothing after them. */
      expectInTurn: async (...expected: string[]) => {
        for (const text of expected) {
          // Much sooner than a message goes away by itself.
          await vi.waitFor(() => expect(texts()).toEqual([text]));
          close();
        }
        await vi.waitFor(() => expect(texts()).toEqual([]));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(texts()).toEqual([]);
      },
    };
  }

  /** Given one after the other, each as one of its own request. */
  async function given(...messages: ['success' | 'info' | 'warn' | 'error', string][]) {
    const page = open();
    for (const [kind, key] of messages) {
      page.notify[kind](key);
      await page.settle();
    }
    return page;
  }

  it('have the name in them as an element of its own, with its language', async () => {
    const { notify, settle } = open();
    await TestBed.inject(LanguageService).use('en');
    notify.success('not.saved', { name: 'سارة' });
    await settle();
    const label = document.querySelector('[matSnackBarLabel]')!;
    expect(label.textContent.trim()).toBe('Not saved: سارة');
    expect(label.querySelector('bdi')!.textContent).toBe('سارة');
    expect(label.querySelector('bdi')!.lang).toBe('ar');
  });

  it('come one after the other, in the order in which they were given', async () => {
    const { expectInTurn } = await given(['success', 'a'], ['info', 'b'], ['success', 'c']);
    await expectInTurn('a', 'b', 'c');
  });

  it.each(['error', 'warn'] as const)(
    'show one of the kind "%s" at once, in place of one that only says what was done',
    async (kind) => {
      const { expectInTurn } = await given(
        ['success', 'saved'],
        ['info', 'sent'],
        [kind, 'failed'],
      );
      await expectInTurn('failed', 'sent');
    },
  );

  it('never lose an error or a warning to another one', async () => {
    const { expectInTurn } = await given(['warn', 'a'], ['error', 'b'], ['warn', 'c']);
    await expectInTurn('a', 'b', 'c');
  });

  it('say the same error once while it shows or waits, as when all of a page fails to load', async () => {
    const { expectInTurn } = await given(
      ...(['error', 'error', 'warn', 'warn', 'error'] as const).map(
        (kind) => [kind, kind] as [typeof kind, string],
      ),
    );
    await expectInTurn('error', 'warn');
  });

  it('say an error again that comes back later, and one that names something else', async () => {
    const { notify, settle, expectInTurn } = await given(['error', 'failed']);
    await expectInTurn('failed');
    notify.error('failed');
    await settle();
    await expectInTurn('failed');
    notify.error('not.saved', { name: 'A' });
    notify.error('not.saved', { name: 'B' });
    await settle();
    await expectInTurn('Not saved: A', 'Not saved: B');
  });
});
