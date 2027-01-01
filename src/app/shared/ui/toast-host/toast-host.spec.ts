import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { LanguageService, NotificationService, provideTheme } from '@core';
import {
  Translation,
  TranslocoService,
  TranslocoTestingModule,
  provideTransloco,
} from '@jsverse/transloco';
import { Observable, Subject, of } from 'rxjs';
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

describe('a message while the language changes', () => {
  const ROOT: Record<string, Translation> = {
    en: { common: { close: 'Close' } },
    ar: { common: { close: 'إغلاق' } },
  };
  const MODULE: Record<string, Translation> = {
    en: { me: { saved: 'Saved by {{name}}.' } },
    ar: { me: { saved: 'حفظه {{name}}.' } },
  };

  /** Opens the app in this language, with the texts of the module "identity" as they are on one of its pages. */
  async function openIn(lang: 'ar' | 'en') {
    /** What is still on its way, by its path. */
    const held = new Map<string, Subject<Translation>>();
    const asked: string[] = [];
    const answer = (path: string) => {
      const [scope, of] = path.includes('/') ? path.split('/') : ['', path];
      return scope ? MODULE[of] : ROOT[of];
    };
    TestBed.configureTestingModule({
      imports: [ToastHost],
      providers: [
        provideTheme(),
        provideTransloco({
          config: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            fallbackLang: 'en',
            missingHandler: { useFallbackTranslation: true, logMissingKey: false },
            reRenderOnLangChange: true,
            failedRetries: 0,
          },
          loader: class {
            getTranslation(path: string): Observable<Translation> {
              asked.push(path);
              return held.get(path) ?? of(answer(path));
            }
          },
        }),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    const language = TestBed.inject(LanguageService);
    const transloco = TestBed.inject(TranslocoService);
    await language.use(lang);
    transloco.load(`identity/${lang}`).subscribe();
    const fixture = TestBed.createComponent(ToastHost);
    const bar = () => document.querySelector<HTMLElement>('mat-snack-bar-container')!;
    return {
      language,
      asked,
      notify: TestBed.inject(NotificationService),
      settle: () => fixture.whenStable(),
      bar,
      label: () => bar().querySelector('[matSnackBarLabel]')!,
      button: () => bar().querySelector('button')!,
      /** What a screen reader has read by then: Material puts the message into this element a moment after it opened. */
      read: () =>
        vi.waitFor(() => {
          const live = bar().querySelector('[aria-live]')!;
          expect(live.textContent.trim()).not.toBe('');
          return live;
        }),
      hold: (path: string) => held.set(path, new Subject()),
      arrive: (path: string) => {
        held.get(path)!.next(answer(path));
        held.get(path)!.complete();
      },
    };
  }

  const shows = (page: Awaited<ReturnType<typeof openIn>>, text: string, close: string) =>
    vi.waitFor(() => {
      expect(page.label().textContent.trim()).toBe(text);
      expect(page.button().textContent.trim()).toBe(close);
    });

  it.each([
    ['ar', 'en', 'Saved by Sara.', 'Close', 'ltr'],
    ['en', 'ar', 'حفظه Sara.', 'إغلاق', 'rtl'],
  ] as const)(
    'has the new words and their direction, from %s to %s',
    async (from, to, text, close, dir) => {
      const page = await openIn(from);
      page.notify.success('identity.me.saved', { name: 'Sara' });
      await page.settle();
      expect(page.label().textContent).not.toContain(text);

      await page.language.use(to);
      await shows(page, text, close);
      expect(page.bar().closest<HTMLElement>('[dir]')!.dir).toBe(dir);
      expect(page.label().querySelector('bdi')!.textContent).toBe('Sara');
    },
  );

  it('gets its words also when their file arrives later, as after a new language in "My profile"', async () => {
    const page = await openIn('en');
    page.hold('identity/ar');
    void page.language.use('ar');
    page.notify.success('identity.me.saved', { name: 'Sara' });
    await page.settle();
    expect(page.label().textContent).not.toContain('حفظه');
    page.arrive('identity/ar');
    await shows(page, 'حفظه Sara.', 'إغلاق');
  });

  it('is not read again, and keeps the focus on its button', async () => {
    const page = await openIn('ar');
    page.notify.error('identity.me.saved', { name: 'Sara' });
    await page.settle();
    const live = await page.read();
    expect(live.getAttribute('aria-live')).toBe('assertive');
    const button = page.button();
    button.focus();

    await page.language.use('en');
    await shows(page, 'Saved by Sara.', 'Close');
    expect(live.getAttribute('aria-live')).toBe('off');
    expect(live.hasAttribute('role')).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('is read in the new language when that changes before it was read', async () => {
    const page = await openIn('ar');
    page.notify.success('identity.me.saved', { name: 'Sara' });
    await page.settle();
    await page.language.use('en');
    await shows(page, 'Saved by Sara.', 'Close');
    const live = await page.read();
    expect(live.textContent).toContain('Saved by Sara.');
    expect(live.getAttribute('aria-live')).toBe('polite');
  });

  it('stays as it is when a file arrives that has nothing to do with it', async () => {
    const page = await openIn('en');
    page.notify.success('identity.me.saved', { name: 'Sara' });
    await page.settle();
    const live = await page.read();
    await new Promise((resolve) =>
      TestBed.inject(TranslocoService).load('home/en').subscribe(resolve),
    );
    await page.settle();
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(page.asked).not.toContain('identity/ar');
  });
});
