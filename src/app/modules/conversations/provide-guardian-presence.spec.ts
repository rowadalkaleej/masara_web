import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, AuthService } from '@core';
import { of } from 'rxjs';
import { CP } from './data-access/permissions';
import { provideGuardianPresence } from './provide-guardian-presence';

describe('provideGuardianPresence', () => {
  const user = signal<{ id: string } | null>(null);
  const accessToken = signal<string | null>(null);
  const permissions = signal<ReadonlySet<string>>(new Set());
  const isGuardian = signal(false);
  const refresh = vi.fn(() => of('fresh'));
  const endSession = vi.fn();

  const release = vi.fn();
  const keepOpen = vi.fn(() => release);
  class LiveConnection {
    readonly keepOpen = keepOpen;
  }
  const load = vi.fn(() => Promise.resolve({ LiveConnection }));

  const signIn = (id: string, ...granted: string[]) => {
    user.set({ id });
    accessToken.set(`token of ${id}`);
    permissions.set(new Set(granted));
  };
  const signOut = () => {
    user.set(null);
    accessToken.set(null);
    permissions.set(new Set());
    isGuardian.set(false);
  };
  const wait = async (ms = 0) => {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(ms);
  };
  function start(loader?: () => Promise<unknown>) {
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            user,
            accessToken,
            refresh,
            endSession,
            isGuardian,
            hasPermission: (p: string) => permissions().has(p),
          },
        },
        { provide: LiveConnection, useFactory: () => new LiveConnection() },
        provideGuardianPresence(loader as Parameters<typeof provideGuardianPresence>[0]),
      ],
    });
    TestBed.tick();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    signOut();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('keeps the connection open for a guardian from sign-in to sign-out', async () => {
    start(load);
    await wait();
    expect(load).not.toHaveBeenCalled();

    signIn('u1', CP.myChildrenView);
    await wait();
    expect(keepOpen).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();

    signOut();
    await wait();
    expect(release).toHaveBeenCalledTimes(1);
    signIn('u1', CP.myChildrenView);
    await wait();
    expect(keepOpen).toHaveBeenCalledTimes(2);
  });

  it('does not even load the code for anybody else', async () => {
    start(load);
    signIn('u2', CP.studentsView);
    await wait(600_000);
    expect(load).not.toHaveBeenCalled();
  });

  it('follows the permissions, and is not disturbed when they are read again or the token is new', async () => {
    start(load);
    signIn('u1');
    await wait();
    expect(keepOpen).not.toHaveBeenCalled();
    permissions.set(new Set([CP.myChildrenView]));
    await wait();
    expect(keepOpen).toHaveBeenCalledTimes(1);

    permissions.set(new Set([CP.myChildrenView, CP.studentsView]));
    accessToken.set('newer');
    await wait();
    expect(release).not.toHaveBeenCalled();
    permissions.set(new Set([CP.studentsView]));
    await wait();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('stays open for a guardian who is staff too when they switch portal, either way', async () => {
    start(load);
    isGuardian.set(true);
    signIn('u1', CP.studentsView);
    await wait();
    expect(keepOpen).toHaveBeenCalledTimes(1);

    permissions.set(new Set([CP.myChildrenView]));
    await wait();
    permissions.set(new Set([CP.studentsView]));
    await wait();
    expect(keepOpen).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
  });

  it('opens nothing when they signed out before the code was there', async () => {
    let loaded!: (module: { LiveConnection: typeof LiveConnection }) => void;
    start(() => new Promise((resolve) => (loaded = resolve)));
    signIn('u1', CP.myChildrenView);
    await wait();
    signOut();
    await wait();
    loaded({ LiveConnection });
    await wait();
    expect(keepOpen).not.toHaveBeenCalled();
  });

  it('tries again later when the code could not be loaded, for as long as it is needed', async () => {
    load.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    load.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    start(load);
    signIn('u1', CP.myChildrenView);
    await wait(59_000);
    expect(load).toHaveBeenCalledTimes(1);
    await wait(1000);
    expect(load).toHaveBeenCalledTimes(2);
    await wait(60_000);
    expect(keepOpen).toHaveBeenCalledTimes(1);

    signOut();
    await wait();
    load.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    signIn('u1', CP.myChildrenView);
    await wait();
    signOut();
    await wait(600_000);
    expect(load).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lets go when the app ends', async () => {
    start(load);
    signIn('u1', CP.myChildrenView);
    await wait();
    TestBed.resetTestingModule();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('holds the real connection, for the next user too, and never touches the session', async () => {
    vi.useRealTimers();
    const requests: { token: string | null; signal: AbortSignal }[] = [];
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
      const token = new Headers(init.headers).get('Authorization');
      requests.push({ token, signal: init.signal! });
      return Promise.resolve(new Response(null, { status: 401 }));
    });
    start();
    signIn('u1', CP.myChildrenView);
    TestBed.tick();
    await vi.waitFor(() => expect(requests).toHaveLength(1), 5000);
    signIn('u2', CP.myChildrenView);
    TestBed.tick();
    expect(requests.map((r) => r.token)).toEqual(['Bearer token of u1', 'Bearer token of u2']);
    signOut();
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toHaveLength(2);
    expect(refresh).not.toHaveBeenCalled();
    expect(endSession).not.toHaveBeenCalled();
  });
});
