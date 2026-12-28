import { DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, AuthService } from '@core';
import { Observable, of, throwError } from 'rxjs';
import { LiveConnection } from './live-connection';
import { LiveEvent } from './live-events';

/** One answer of the fake API to `GET /live`, held open like the real one. */
class FakeStream {
  aborted = false;
  private controller!: ReadableStreamDefaultController<Uint8Array>;
  private resolve!: (response: Response) => void;
  readonly response: Promise<Response>;

  constructor(
    readonly url: string,
    readonly authorization: string | null,
    signal: AbortSignal,
  ) {
    this.response = new Promise<Response>((resolve, reject) => {
      this.resolve = resolve;
      signal.addEventListener('abort', () => {
        this.aborted = true;
        reject(new DOMException('', 'AbortError'));
        try {
          this.controller?.error(new DOMException('', 'AbortError'));
        } catch {
          // Ended before.
        }
      });
    });
  }

  async answer(status = 200): Promise<void> {
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (this.controller = c) });
    this.resolve(new Response(body, { status }));
    await settle();
  }

  async refuse(code: string): Promise<void> {
    this.resolve(new Response(JSON.stringify({ code }), { status: 403 }));
    await settle();
  }

  async write(text: string): Promise<void> {
    this.controller.enqueue(new TextEncoder().encode(text));
    await settle();
  }

  send(name: string, data: object = {}): Promise<void> {
    return this.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  async connect(keepAliveSeconds = 15): Promise<void> {
    await this.answer();
    await this.send('connected', { keepAliveSeconds });
  }

  async end(): Promise<void> {
    this.controller.close();
    await settle();
  }

  async fail(): Promise<void> {
    this.controller.error(new TypeError('network error'));
    await settle();
  }
}

/** Lets what was read from a stream arrive; no time passes. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0);
}

describe('LiveConnection', () => {
  const user = signal<{ id: string } | null>(null);
  const accessToken = signal<string | null>(null);
  let refresh: ReturnType<typeof vi.fn<() => Observable<string>>>;
  const endSession = vi.fn();
  const leaveGuardianPortal = vi.fn();
  let requests: FakeStream[];
  let live: LiveConnection;
  let visibility: DocumentVisibilityState;

  const latest = () => requests[requests.length - 1];
  const wait = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
  };

  /** A screen that needs the connection, until `leave`. */
  function openScreen() {
    const leaving: (() => void)[] = [];
    const destroyRef = {
      destroyed: false,
      onDestroy: (callback: () => void) => {
        leaving.push(callback);
        return () => undefined;
      },
    } as DestroyRef;
    const events: LiveEvent[] = [];
    live.events(destroyRef).subscribe((e) => events.push(e));
    return { events, leave: () => leaving.forEach((callback) => callback()) };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    // Every wait is its middle value.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    requests = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const request = new FakeStream(
        url,
        new Headers(init.headers).get('Authorization'),
        init.signal!,
      );
      requests.push(request);
      return request.response;
    });
    user.set({ id: 'u1' });
    accessToken.set('token');
    refresh = vi.fn(() => {
      accessToken.set('fresh');
      return of('fresh');
    });
    endSession.mockReset();
    leaveGuardianPortal.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            user,
            accessToken,
            refresh: () => refresh(),
            endSession,
            leaveGuardianPortal,
          },
        },
      ],
    });
    live = TestBed.inject(LiveConnection);
    TestBed.tick();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('its life', () => {
    it('opens for the first screen, with the token in the header and not in the address', () => {
      expect(requests).toHaveLength(0);
      openScreen();
      expect(requests).toHaveLength(1);
      expect(latest().url).toBe('/api/v1/conversations/live');
      expect(latest().authorization).toBe('Bearer token');
    });

    it('is shared by the screens and closes with the last one', async () => {
      const first = openScreen();
      const second = openScreen();
      await latest().connect();
      expect(requests).toHaveLength(1);
      expect(first.events.map((e) => e.name)).toEqual(['connected']);
      expect(second.events.map((e) => e.name)).toEqual(['connected']);

      first.leave();
      await wait(1000);
      expect(latest().aborted).toBe(false);
      await latest().send('typing', { conversationId: 'c1' });
      expect(first.events).toHaveLength(1);
      expect(second.events).toHaveLength(2);

      second.leave();
      await wait(1000);
      expect(latest().aborted).toBe(true);
      await wait(120_000);
      expect(requests).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('stays open when one screen makes way for the next', async () => {
      const first = openScreen();
      await latest().connect();
      first.leave();
      const second = openScreen();
      await wait(1000);
      expect(requests).toHaveLength(1);
      expect(latest().aborted).toBe(false);
      await latest().send('typing', { conversationId: 'c1' });
      expect(second.events).toHaveLength(1);
    });

    it('closes on sign-out and tells nothing more', async () => {
      const { events } = openScreen();
      await latest().connect();
      user.set(null);
      accessToken.set(null);
      // Even what arrives before the app has noticed.
      await latest().send('typing', { conversationId: 'c1' });
      expect(events).toHaveLength(1);
      TestBed.tick();
      expect(latest().aborted).toBe(true);
      await wait(120_000);
      expect(requests).toHaveLength(1);
      expect(live.problem()).toBeNull();
    });

    it('opens anew for another user', async () => {
      openScreen();
      await latest().connect();
      user.set({ id: 'u2' });
      accessToken.set('theirs');
      TestBed.tick();
      expect(requests[0].aborted).toBe(true);
      expect(requests).toHaveLength(2);
      expect(latest().authorization).toBe('Bearer theirs');
    });

    it('stays as it is when the token is refreshed in time', async () => {
      openScreen();
      await latest().connect();
      accessToken.set('fresh');
      TestBed.tick();
      await wait(1000);
      expect(requests).toHaveLength(1);
      expect(latest().aborted).toBe(false);
    });

    it('lets go of everything when the app ends', async () => {
      openScreen();
      await latest().connect();
      TestBed.resetTestingModule();
      expect(latest().aborted).toBe(true);
      window.dispatchEvent(new Event('online'));
      await wait(120_000);
      expect(requests).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('kept open without a screen', () => {
    it('is one connection, which screens share and do not close or open again', async () => {
      const release = live.keepOpen();
      expect(requests).toHaveLength(1);
      await latest().connect();
      for (let i = 0; i < 3; i++) {
        const { events, leave } = openScreen();
        await latest().send('typing', { conversationId: 'c1' });
        expect(events).toHaveLength(1);
        leave();
        await wait(1000);
      }
      expect(requests).toHaveLength(1);
      expect(latest().aborted).toBe(false);

      release();
      await wait(1000);
      expect(latest().aborted).toBe(true);
      await wait(120_000);
      expect(requests).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('stays for a screen that still needs it when it is let go, however often that is said', async () => {
      const release = live.keepOpen();
      await latest().connect();
      const { leave } = openScreen();
      release();
      release();
      await wait(1000);
      expect(latest().aborted).toBe(false);
      leave();
      await wait(1000);
      expect(latest().aborted).toBe(true);
    });

    it('follows sign-out and a change of user, and comes back when it is lost', async () => {
      live.keepOpen();
      await latest().connect();
      user.set({ id: 'u2' });
      accessToken.set('theirs');
      TestBed.tick();
      expect(requests[0].aborted).toBe(true);
      expect(latest().authorization).toBe('Bearer theirs');
      await latest().connect();
      await latest().fail();
      await wait(1000);
      expect(requests).toHaveLength(3);

      user.set(null);
      accessToken.set(null);
      TestBed.tick();
      await wait(120_000);
      expect(requests[2].aborted).toBe(true);
      expect(requests).toHaveLength(3);
    });

    it('leaves an expired token to the app: it neither refreshes it nor ends the session', async () => {
      refresh = vi.fn(() => throwError(() => ({ status: 401, code: 'auth.session_expired' })));
      live.keepOpen();
      await latest().answer(401);
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(3_600_000);
      expect(requests).toHaveLength(1);
      expect(refresh).not.toHaveBeenCalled();
      expect(endSession).not.toHaveBeenCalled();

      accessToken.set('fresh');
      TestBed.tick();
      expect(requests).toHaveLength(2);
      expect(latest().authorization).toBe('Bearer fresh');
      await latest().connect();
      await latest().end();
      await wait(1000);
      expect(requests).toHaveLength(3);
    });

    it('goes on when the app refreshed the token while the old one was being refused', async () => {
      live.keepOpen();
      accessToken.set('fresh');
      TestBed.tick();
      await latest().answer(401);
      await wait(1000);
      expect(requests).toHaveLength(2);
      expect(latest().authorization).toBe('Bearer fresh');
      expect(refresh).not.toHaveBeenCalled();
    });

    it('refreshes the token as soon as a screen needs the connection', async () => {
      live.keepOpen();
      await latest().answer(401);
      openScreen();
      expect(requests).toHaveLength(2);
      await latest().answer(401);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(latest().authorization).toBe('Bearer fresh');
      TestBed.tick();
      await latest().connect();
      expect(requests).toHaveLength(3);
      expect(live.problem()).toBeNull();
    });
  });

  describe('what it tells', () => {
    it('tells each event once, whatever pieces it came in', async () => {
      const { events } = openScreen();
      await latest().connect();
      await latest().write('event: messagePosted\r\ndata: {"conver');
      expect(events).toHaveLength(1);
      await latest().write(
        'sationId":"c1"}\r\n\r\nevent: typing\ndata: {"forSeconds":6}\n\nevent: ty',
      );
      expect(events.slice(1)).toEqual([
        { name: 'messagePosted', data: { conversationId: 'c1' } },
        { name: 'typing', data: { forSeconds: 6 } },
      ]);
    });

    it('passes over what it does not know, cannot read, or keeps to itself', async () => {
      const { events } = openScreen();
      await latest().connect();
      await latest().write('event: typing\ndata: {oops\n\n');
      await latest().send('somethingNew');
      await latest().send('toString');
      await latest().send('keepAlive');
      await latest().send('presence', { userId: 'u1' });
      expect(events.map((e) => e.name)).toEqual(['connected', 'presence']);
      expect(requests).toHaveLength(1);
    });
  });

  describe('when it is lost', () => {
    it('comes back after a wait that grows to at most 30 seconds, and is short again once connected', async () => {
      const { events } = openScreen();
      await latest().connect();
      await latest().fail();
      for (const ms of [1000, 2000, 4000, 8000, 16_000, 20_000, 20_000]) {
        const before = requests.length;
        await wait(ms - 1);
        expect(requests).toHaveLength(before);
        await wait(1);
        expect(requests).toHaveLength(before + 1);
        await latest().answer(503);
      }
      await wait(20_000);
      await latest().connect();
      expect(events.map((e) => e.name)).toEqual(['connected', 'connected']);

      const before = requests.length;
      await latest().end();
      await wait(1000);
      expect(requests).toHaveLength(before + 1);
    });

    it.each([
      [0, 500, 10_000],
      [0.9999, 1500, 30_000],
    ])('spreads the waits (%d)', async (random, first, longest) => {
      vi.mocked(Math.random).mockReturnValue(random);
      openScreen();
      await latest().answer(503);
      await wait(first);
      expect(requests).toHaveLength(2);
      for (let i = 0; i < 8; i++) {
        await latest().answer(503);
        await wait(30_000);
      }
      const before = requests.length;
      await latest().answer(503);
      await wait(longest - 100);
      expect(requests).toHaveLength(before);
      await wait(100);
      expect(requests).toHaveLength(before + 1);
    });

    it.each(['online', 'visible'])('comes back at once when the browser is %s', async (again) => {
      openScreen();
      for (let i = 0; i < 6; i++) {
        await latest().answer(503);
        await wait(30_000);
      }
      await latest().answer(503);
      const before = requests.length;
      if (again === 'online') {
        window.dispatchEvent(new Event('online'));
      } else {
        visibility = 'hidden';
        document.dispatchEvent(new Event('visibilitychange'));
        expect(requests).toHaveLength(before);
        visibility = 'visible';
        document.dispatchEvent(new Event('visibilitychange'));
      }
      expect(requests).toHaveLength(before + 1);
      // One connection, not a second one when the wait is over.
      await latest().connect();
      await wait(14_000);
      expect(requests).toHaveLength(before + 1);
    });

    it('leaves the Guardian portal when that is closed, and does not come back by itself', async () => {
      openScreen();
      await latest().refuse('identity.guardian_portal.closed');
      expect(leaveGuardianPortal).toHaveBeenCalledOnce();
      await wait(60_000);
      expect(requests).toHaveLength(1);
    });

    it('comes back after another refusal', async () => {
      openScreen();
      await latest().refuse('forbidden');
      await wait(1000);
      expect(requests).toHaveLength(2);
      expect(leaveGuardianPortal).not.toHaveBeenCalled();
    });

    it('comes back at once when the browser is online, also in a tab nobody sees', async () => {
      openScreen();
      await latest().answer(503);
      visibility = 'hidden';
      window.dispatchEvent(new Event('online'));
      expect(requests).toHaveLength(2);
    });

    it('leaves a working connection alone when the tab is shown', async () => {
      openScreen();
      await latest().connect();
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('online'));
      expect(requests).toHaveLength(1);
      expect(latest().aborted).toBe(false);
    });

    it('takes a silent connection for dead, and one with keep-alives for alive', async () => {
      openScreen();
      await latest().connect(15);
      for (let i = 0; i < 10; i++) {
        await wait(15_000);
        await latest().send('keepAlive');
      }
      expect(requests).toHaveLength(1);

      await wait(29_000);
      expect(latest().aborted).toBe(false);
      await wait(1000);
      expect(requests[0].aborted).toBe(true);
      await wait(1000);
      expect(requests).toHaveLength(2);
    });

    it('gives up on a request that is never answered', async () => {
      openScreen();
      await wait(30_000);
      expect(requests[0].aborted).toBe(true);
      await wait(1000);
      expect(requests).toHaveLength(2);
    });

    it('finds out at once that it died while the computer slept', async () => {
      openScreen();
      await latest().connect(15);
      // Timers stand still during sleep; the clock does not.
      vi.setSystemTime(Date.now() + 3_600_000);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(requests[0].aborted).toBe(true);
      expect(requests).toHaveLength(2);
    });
  });

  describe('the sign-in', () => {
    it('refreshes an expired token once and goes on with the new one', async () => {
      const { events } = openScreen();
      await latest().answer(401);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(requests).toHaveLength(2);
      expect(latest().authorization).toBe('Bearer fresh');
      await latest().connect();
      TestBed.tick();
      expect(events).toHaveLength(1);
      expect(requests).toHaveLength(2);
    });

    it('does not go round in circles when the new token is refused too', async () => {
      const screen = openScreen();
      await latest().answer(401);
      await latest().answer(401);
      TestBed.tick();
      window.dispatchEvent(new Event('online'));
      await wait(300_000);
      expect(requests).toHaveLength(2);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(endSession).not.toHaveBeenCalled();
      expect(live.problem()).toBe('down');

      // The next screen is told too.
      screen.leave();
      await wait(1000);
      expect(live.problem()).toBeNull();
      openScreen();
      await wait(3000);
      expect(live.problem()).toBe('down');
      expect(requests).toHaveLength(2);

      // The app's own refresh brings another token: worth another try.
      accessToken.set('newer');
      TestBed.tick();
      expect(requests).toHaveLength(3);
      expect(latest().authorization).toBe('Bearer newer');
      await latest().connect();
      await latest().fail();
      window.dispatchEvent(new Event('online'));
      expect(requests).toHaveLength(4);
    });

    it('ends the session when the refresh is refused, as any other request does', async () => {
      refresh = vi.fn(() => throwError(() => ({ status: 401, code: 'auth.session_expired' })));
      openScreen();
      await latest().answer(401);
      expect(endSession).toHaveBeenCalledTimes(1);
      await wait(300_000);
      expect(requests).toHaveLength(1);
    });

    it('keeps the session and tries again when the refresh could not be asked', async () => {
      refresh = vi.fn(() => throwError(() => ({ status: 0, code: 'network.unreachable' })));
      openScreen();
      await latest().answer(401);
      expect(endSession).not.toHaveBeenCalled();
      await wait(1000);
      expect(requests).toHaveLength(2);
    });
  });

  describe('what the screens say about it', () => {
    it('says that it is down only after a moment, until it is back', async () => {
      openScreen();
      expect(live.problem()).toBeNull();
      await latest().connect();
      await latest().end();
      await wait(1000);
      await latest().connect();
      await wait(10_000);
      expect(live.problem()).toBeNull();

      await latest().fail();
      await wait(1000);
      await latest().answer(503);
      expect(live.problem()).toBeNull();
      await wait(2000);
      expect(live.problem()).toBe('down');
      await latest().connect();
      expect(live.problem()).toBeNull();
    });

    it('stays away when a newer window took its place, until the person asks for it here', async () => {
      const { events, leave } = openScreen();
      await latest().connect();
      await latest().send('closed', { reason: 'tooManyConnections' });
      expect(latest().aborted).toBe(true);
      expect(live.problem()).toBe('elsewhere');
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
      accessToken.set('fresh');
      TestBed.tick();
      leave();
      await wait(300_000);
      const next = openScreen();
      await wait(300_000);
      expect(requests).toHaveLength(1);
      expect(live.problem()).toBe('elsewhere');

      live.resume();
      expect(live.problem()).toBeNull();
      expect(requests).toHaveLength(2);
      await latest().connect();
      expect(events).toHaveLength(1);
      expect(next.events.map((e) => e.name)).toEqual(['connected']);
    });

    it('comes back by itself when the server closed it for another reason', async () => {
      openScreen();
      await latest().connect();
      await latest().send('closed', { reason: 'other' });
      await latest().end();
      await wait(1000);
      expect(requests).toHaveLength(2);
    });
  });
});
