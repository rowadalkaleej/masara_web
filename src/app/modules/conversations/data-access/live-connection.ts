import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { APP_CONFIG, AUTH_ERROR, ApiError, AuthService } from '@core';
import { Observable, Subject, firstValueFrom } from 'rxjs';
import { EventStreamParser, StreamedEvent } from './event-stream';
import { LiveEvent, isLiveEvent } from './live-events';

/** The first wait before connecting again. It doubles up to the longest, and each is spread by half to one and a half
 * times, so that not everybody comes back at once after a restart of the API: 30 seconds at most. */
const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 20_000;
/** What the API says itself comes with `connected`; until then this. */
const DEFAULT_KEEP_ALIVE_SECONDS = 15;
/** A connection is dead after this many keep-alives that did not come. */
const MISSED_KEEP_ALIVES = 2;
/** A connection that is back sooner is not worth telling: the API ends each one with its access token. */
const TELL_DOWN_AFTER_MS = 3_000;

/** `down`: it is being opened again. `elsewhere`: a newer window of the same user took its place. */
export type LiveProblem = 'down' | 'elsewhere';

/**
 * The one live connection of this tab (`GET conversations/live`), open while a screen needs it, or for as long as it is
 * kept open, and somebody is signed in. It is read with `fetch`, because `EventSource` cannot send the token in a
 * header, and it comes back by itself.
 */
@Injectable({ providedIn: 'root' })
export class LiveConnection {
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(APP_CONFIG).apiBaseUrl}/v1/conversations/live`;

  private readonly told = new Subject<LiveEvent>();
  private readonly problemState = signal<LiveProblem | null>(null);
  /** What to say about it, if anything. */
  readonly problem = this.problemState.asReadonly();

  private screens = 0;
  /** Those who keep it open whatever the screen. */
  private keepers = 0;
  private userId: string | undefined;
  /** The request that is open or being opened. */
  private request: AbortController | null = null;
  private attempts = 0;
  private keepAliveSeconds = DEFAULT_KEEP_ALIVE_SECONDS;
  private heardAt = 0;
  /** The token that was refused although it was new: only another one is worth a try. */
  private refusedToken: string | null = null;
  /** The token that was refused while no screen was open: the app refreshes it in its own time, or ends the session. */
  private expiredToken: string | null = null;

  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private deadTimer: ReturnType<typeof setTimeout> | undefined;
  private downTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const userId = this.auth.user()?.id;
      const token = this.auth.accessToken();
      untracked(() => this.signInChanged(userId, token));
    });
    inject(DestroyRef).onDestroy(() => this.close());
  }

  /** What the connection tells, which stays open for this until the caller is destroyed. A screen reads its data again
   * after every `connected`. */
  events(destroyRef: DestroyRef): Observable<LiveEvent> {
    this.screens++;
    clearTimeout(this.closeTimer);
    if (this.screens === 1) this.open();
    destroyRef.onDestroy(() => {
      this.screens--;
      this.letGo();
    });
    return this.told.pipe(takeUntilDestroyed(destroyRef));
  }

  /** Keeps it open without a screen, until the returned function is called. The person asked for nothing then, so an
   * expired token is left to the app: this neither keeps the session alive nor ends it. */
  keepOpen(): () => void {
    this.keepers++;
    clearTimeout(this.closeTimer);
    this.open();
    let isKept = true;
    return () => {
      if (!isKept) return;
      isKept = false;
      this.keepers--;
      this.letGo();
    };
  }

  private get isNeeded(): boolean {
    return this.screens > 0 || this.keepers > 0;
  }

  private letGo(): void {
    // Not at once: the next screen may need it, and opens right after this one is gone.
    if (!this.isNeeded) this.closeTimer = setTimeout(() => this.close());
  }

  /** Opens it here after a newer window took its place; the oldest other one closes for it. */
  resume(): void {
    if (this.problemState() !== 'elsewhere') return;
    this.problemState.set(null);
    this.open();
  }

  private signInChanged(userId: string | undefined, token: string | null): void {
    if (userId !== this.userId) {
      this.close();
      this.problemState.set(null);
      this.refusedToken = this.expiredToken = null;
      if (this.isNeeded) this.open();
      return;
    }
    const waitsFor = this.refusedToken ?? this.expiredToken;
    if (waitsFor && token !== waitsFor) {
      this.refusedToken = this.expiredToken = null;
      if (this.isNeeded) this.connect();
    }
  }

  private open(): void {
    this.userId = untracked(this.auth.user)?.id;
    // Still open from the screen before, or not to be opened.
    if (this.request || !this.userId || untracked(this.problemState) === 'elsewhere') return;
    window.addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    if (this.refusedToken) {
      this.tellDown();
      return;
    }
    this.attempts = 0;
    this.expiredToken = null;
    this.connect();
  }

  private close(): void {
    window.removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    this.drop();
    clearTimeout(this.closeTimer);
    clearTimeout(this.downTimer);
    this.downTimer = undefined;
    if (untracked(this.problemState) === 'down') this.problemState.set(null);
  }

  /** Ends the request and what waits on it. */
  private drop(): void {
    const request = this.request;
    this.request = null;
    clearTimeout(this.retryTimer);
    clearTimeout(this.deadTimer);
    request?.abort();
  }

  private connect(): void {
    this.drop();
    this.tellDown();
    const request = new AbortController();
    this.request = request;
    this.keepAliveSeconds = DEFAULT_KEEP_ALIVE_SECONDS;
    this.heard();
    void this.listen(request)
      .catch(() => true)
      .then((again) => {
        if (this.request === request) this.lost(again);
      });
  }

  /** Until the connection ends. False when there is no use in trying again. */
  private async listen(request: AbortController): Promise<boolean> {
    let token = untracked(this.auth.accessToken);
    let response = await this.send(token, request);
    if (response.status === 401) {
      void response.body?.cancel();
      if (this.request !== request) return false;
      if (!this.screens) {
        // Refreshed meanwhile: that one is worth a try.
        if (untracked(this.auth.accessToken) !== token) return true;
        this.expiredToken = token;
        return false;
      }
      token = await this.freshToken();
      if (!token || this.request !== request) return false;
      response = await this.send(token, request);
      if (response.status === 401) {
        this.refusedToken = token;
        return false;
      }
    }
    if (response.status === 403) {
      // Read with fetch, so the app's own handling of errors does not see it.
      const problem = (await response.json().catch(() => null)) as { code?: string } | null;
      if (this.request !== request) return false;
      if (problem?.code !== AUTH_ERROR.guardianPortalClosed) return true;
      void this.auth.leaveGuardianPortal();
      return false;
    }
    if (!response.ok || !response.body) return true;

    const reader = response.body.getReader();
    const parser = new EventStreamParser();
    while (this.request === request) {
      const { done, value } = await reader.read();
      if (done || this.request !== request) break;
      this.heard();
      for (const event of parser.push(value)) {
        // An event may end the connection, and the sign-in may be over before the app has noticed.
        if (this.request === request && this.auth.user()?.id === this.userId) this.receive(event);
      }
    }
    return true;
  }

  /** Without the other headers of the app's requests, which would change nothing here: an event is told by what the user
   * may see in the branch of its conversation, whatever `X-Branch-Id` is (and one connection serves every branch), and
   * it has no text that `Accept-Language` could choose: names come in both languages. */
  private send(token: string | null, request: AbortController): Promise<Response> {
    return fetch(this.url, {
      headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: request.signal,
    });
  }

  /** As the app's own requests do it (`authInterceptor`), except that a refresh nobody answered does not sign the user
   * out: nothing they did is waiting for it. Null when the session has ended. */
  private async freshToken(): Promise<string | null> {
    try {
      return await firstValueFrom(this.auth.refresh());
    } catch (e) {
      if ((e as ApiError).status !== 401) throw e;
      this.auth.endSession();
      return null;
    }
  }

  private receive(event: StreamedEvent): void {
    let data: unknown;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (event.name === 'closed') {
      if ((data as { reason?: string } | null)?.reason !== 'tooManyConnections') return;
      this.close();
      this.problemState.set('elsewhere');
      return;
    }
    const told = { name: event.name, data };
    if (!isLiveEvent(told)) return;
    if (told.name === 'connected') {
      this.attempts = 0;
      this.keepAliveSeconds = told.data.keepAliveSeconds || DEFAULT_KEEP_ALIVE_SECONDS;
      this.heard();
      clearTimeout(this.downTimer);
      this.downTimer = undefined;
      this.problemState.set(null);
    }
    this.told.next(told);
  }

  private lost(again: boolean): void {
    this.drop();
    if (!again) return;
    const wait = Math.min(FIRST_WAIT_MS * 2 ** this.attempts++, LONGEST_WAIT_MS);
    this.tellDown();
    this.retryTimer = setTimeout(() => this.connect(), wait * (0.5 + Math.random()));
  }

  private tellDown(): void {
    this.downTimer ??= setTimeout(() => this.problemState.set('down'), TELL_DOWN_AFTER_MS);
  }

  private get deadAfterMs(): number {
    return this.keepAliveSeconds * MISSED_KEEP_ALIVES * 1000;
  }

  /** Something came, so it is alive. */
  private heard(): void {
    this.heardAt = Date.now();
    clearTimeout(this.deadTimer);
    this.deadTimer = setTimeout(() => this.lost(true), this.deadAfterMs);
  }

  /** The browser is online again or the tab is shown: no more waiting, and a connection that died while the computer
   * slept is noticed now. */
  private readonly wake = (event: Event): void => {
    if (this.refusedToken || this.expiredToken) return;
    if (event.type === 'visibilitychange' && document.visibilityState === 'hidden') return;
    if (!this.request || Date.now() - this.heardAt >= this.deadAfterMs) this.connect();
  };
}
