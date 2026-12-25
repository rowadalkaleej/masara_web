import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from '../http/auth.interceptor';
import { errorInterceptor } from '../http/error.interceptor';
import { AuthService } from './auth.service';
import { IdleWatch } from './idle-watch';
import { authResponse } from './testing';
import { UserActivity } from './user-activity';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const STEP = 5 * SECOND;

/** The API's rules for one session: the idle limit counts from the activity it is told of. */
class Api {
  readonly start = Date.now();
  idleMinutes = 60;
  absoluteMinutes = 12 * 60;
  isDown = false;
  lastActivity = this.start;
  tokenEnds = 0;
  refreshes = 0;

  get ends(): number {
    return Math.min(
      this.lastActivity + this.idleMinutes * MINUTE,
      this.start + this.absoluteMinutes * MINUTE,
    );
  }

  answer() {
    this.tokenEnds = Date.now() + 15 * MINUTE;
    return {
      ...authResponse('t' + this.refreshes),
      sessionEndsInSeconds: (this.ends - Date.now()) / SECOND,
      activityExtendsSession: this.ends < this.start + this.absoluteMinutes * MINUTE,
    };
  }

  serve(controller: HttpTestingController): void {
    const refused = { status: 401, statusText: 'Unauthorized' };
    for (const r of controller.match(() => true)) {
      if (r.cancelled) continue;
      const { url, body } = r.request;
      if (this.isDown) r.flush(null, { status: 503, statusText: 'Down' });
      else if (url.endsWith('/auth/refresh')) {
        this.refreshes++;
        const isOver = Date.now() >= this.ends;
        const idleSeconds = (body as { idleSeconds: number } | null)?.idleSeconds;
        if (idleSeconds !== undefined) {
          this.lastActivity = Math.max(this.lastActivity, Date.now() - idleSeconds * SECOND);
        }
        if (isOver || Date.now() >= this.ends) r.flush({}, refused);
        else r.flush(this.answer());
      } else if (Date.now() >= Math.min(this.tokenEnds, this.ends)) r.flush({}, refused);
      else if (url.endsWith('/permissions')) r.flush({ branchId: null, permissions: [] });
      else r.flush([]);
    }
  }
}

describe('IdleWatch', () => {
  let controller: HttpTestingController;
  let auth: AuthService;
  let watch: IdleWatch;
  let api: Api;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    watch = TestBed.inject(IdleWatch);
    api = new Api();
  });

  afterEach(() => vi.useRealTimers());

  function signIn(): void {
    auth.signIn('a@b.c', 'x').subscribe();
    controller.expectOne('/api/v1/identity/auth/login').flush(api.answer());
  }

  /** Lets time pass, and says after how many minutes since the sign-in the user was warned and signed out, if so. */
  async function pass(minutes: number, each: () => void = () => undefined) {
    let warnedAt: number | null = null;
    let signedOutAt: number | null = null;
    const until = Date.now() + minutes * MINUTE;
    while (Date.now() < until && signedOutAt === null) {
      await vi.advanceTimersByTimeAsync(STEP);
      each();
      TestBed.tick();
      api.serve(controller);
      await vi.advanceTimersByTimeAsync(0);
      TestBed.tick();
      const at = (Date.now() - api.start) / MINUTE;
      if (watch.warning() !== null) warnedAt ??= at;
      if (!auth.isAuthenticated()) signedOutAt = at;
    }
    return { warnedAt, signedOutAt };
  }

  const type = () => document.dispatchEvent(new Event('keydown'));
  const near = (minutes: number) => expect.closeTo(minutes, 0);

  it('warns a user who does nothing, then signs them out at the limit', async () => {
    signIn();
    expect(await pass(120)).toEqual({ warnedAt: near(58), signedOutAt: near(60) });
    expect(watch.warning()).toBeNull();
  });

  it('is not held up by what the app asks for by itself', async () => {
    signIn();
    const http = TestBed.inject(HttpClient);
    let i = 0;
    // The bell, and an open conversation whose connection comes back.
    const poll = () => {
      if (++i % 12) return;
      http.get('/api/v1/notifications/me').subscribe({ error: () => undefined });
      auth.refresh().subscribe({ error: () => undefined });
    };
    expect(await pass(120, poll)).toEqual({ warnedAt: near(58), signedOutAt: near(60) });
  });

  it.each([5, 60])(
    'keeps a user who works signed in until the absolute limit, idle limit %i',
    async (idleMinutes) => {
      api.idleMinutes = idleMinutes;
      signIn();
      expect(await pass(13 * 60, type)).toEqual({ warnedAt: null, signedOutAt: near(12 * 60) });
      expect(api.refreshes).toBeLessThan(300);
    },
  );

  it('counts from the last thing the user did', async () => {
    signIn();
    await pass(30);
    type();
    expect(await pass(120)).toEqual({ warnedAt: near(88), signedOutAt: near(90) });
  });

  it('keeps the user signed in when they answer the warning', async () => {
    signIn();
    expect((await pass(59)).warnedAt).toEqual(near(58));
    watch.stay();
    expect(await pass(1)).toEqual({ warnedAt: null, signedOutAt: null });
    expect(await pass(120)).toEqual({ warnedAt: near(117), signedOutAt: near(119) });
  });

  it('takes the warning back when the user works in another tab', async () => {
    signIn();
    await pass(59);
    expect(watch.warning()).not.toBeNull();
    localStorage.setItem('masara.lastActivity', String(Date.now()));
    window.dispatchEvent(new StorageEvent('storage', { key: 'masara.lastActivity' }));
    expect(await pass(50)).toEqual({ warnedAt: null, signedOutAt: null });
  });

  it('follows a changed setting', async () => {
    signIn();
    await pass(5);
    api.idleMinutes = 90;
    expect(await pass(180)).toEqual({ warnedAt: near(88), signedOutAt: near(90) });
  });

  it('follows a setting raised after the last refresh, instead of warning', async () => {
    signIn();
    await pass(57);
    api.idleMinutes = 90;
    expect(await pass(25)).toEqual({ warnedAt: null, signedOutAt: null });
  });

  it('signs out at the absolute limit without offering to stay', async () => {
    api.absoluteMinutes = 60;
    signIn();
    expect(await pass(120)).toEqual({ warnedAt: null, signedOutAt: near(60) });
  });

  it('does not end the session before the limit because the API did not answer', async () => {
    signIn();
    await pass(57.5);
    api.isDown = true;
    expect((await pass(1)).signedOutAt).toBeNull();
    api.isDown = false;
    expect(await pass(10)).toEqual({ warnedAt: near(58.6), signedOutAt: near(60) });
  });

  it('does nothing with an API that does not tell when the session ends', async () => {
    auth.signIn('a@b.c', 'x').subscribe();
    controller.expectOne('/api/v1/identity/auth/login').flush(authResponse('old'));
    TestBed.tick();
    expect(auth.sessionEnd()).toBeNull();
    expect(watch.warning()).toBeNull();
  });

  it('says how long ago the user did something, and nothing when that is not known', async () => {
    signIn();
    await vi.advanceTimersByTimeAsync(90_500);
    auth.refresh().subscribe();
    expect(controller.expectOne('/api/v1/identity/auth/refresh').request.body).toEqual({
      idleSeconds: 90,
    });
  });
});

describe('AuthService.refresh in several tabs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('waits for the tab that is refreshing, and lets go when its session ends', async () => {
    localStorage.clear();
    let grant: () => Promise<void> = () => Promise.resolve();
    const request = vi.fn(
      (_: string, options: { signal: AbortSignal }, run: () => Promise<void>) =>
        new Promise<void>((resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('aborted')));
          grant = () => run().then(resolve);
        }),
    );
    vi.stubGlobal('navigator', { locks: { request } });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const controller = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    const url = '/api/v1/identity/auth/refresh';

    const done = vi.fn();
    auth.refresh().subscribe(done);
    controller.expectNone(url);
    TestBed.inject(UserActivity).mark(); // told, though it came after the question
    const released = grant();
    const sent = controller.expectOne(url);
    expect(sent.request.body).toEqual({ idleSeconds: 0 });
    sent.flush(authResponse('t'));
    await released;
    expect(done).toHaveBeenCalledExactlyOnceWith('t');

    const dropped = vi.fn();
    auth.refresh().subscribe({ error: dropped });
    auth.endSession();
    expect(dropped).toHaveBeenCalledOnce();
    await grant();
    controller.expectNone(url);
  });
});
