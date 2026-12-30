import { HttpClient, HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { NavigationSkipped, NavigationStart, Router } from '@angular/router';
import {
  Observable,
  Subject,
  Subscription,
  catchError,
  defer,
  filter,
  finalize,
  firstValueFrom,
  from,
  map,
  merge,
  of,
  shareReplay,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { BranchContextService } from '../branch/branch-context.service';
import { NavBadgesService } from '../navigation/nav-badges';
import { openAgain } from '../navigation/open-again';
import { APP_CONFIG } from '../config/app-config';
import { isApiError } from '../http/api-error';
import { REQUEST_BRANCH_ID, silentErrors, skipAuthRetry } from '../http/http-context';
import { NotificationService } from '../notifications/notification.service';
import { AUTH_ERROR, AuthResponse, AuthUser } from './auth.models';
import { Portal, PortalSwitch } from './portal';
import { UserActivity } from './user-activity';

/** `unknown` until the start-up restore has answered. */
export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

interface Session {
  accessToken: string;
  expiresAt: number;
  user: AuthUser;
}

/** When the session ends if the user does nothing, as the last sign-in or refresh told. */
export interface SessionEnd {
  at: number;
  /** False when it ends then whatever the user does. */
  activityExtends: boolean;
  learnedAt: number;
  /** The last activity the API knew of when it answered. */
  toldActivityAt: number | null;
}

/** What `me/permissions` answers. An older API leaves out `isGuardian`, `portal` and `portals`. */
interface Access {
  branchId: string | null;
  permissions: string[];
  isGuardian?: boolean;
  portal?: Portal | null;
  portals?: Portal[];
}

/** Held by the tab that refreshes. */
const REFRESH_LOCK = 'masara.refresh';

const PORTAL_STORAGE_PREFIX = 'masara.portal.';

/** Refresh this long before the access token expires. */
const REFRESH_LEAD_MS = 60_000;
/** Never schedule a refresh sooner than this (a clock skew or a very short token). */
const MIN_REFRESH_DELAY_MS = 5_000;

export const SIGN_IN_PATH = '/auth/sign-in';
/** The page that says that the Guardian portal is closed for now. */
export const GUARDIAN_PORTAL_CLOSED_PATH = '/auth/guardian-portal-closed';

/** What callers of `refresh()` get when the session it was for ended meanwhile: there is nothing left to end or say. */
export class RefreshDroppedError extends Error {}

/**
 * The signed-in session. The access token lives only in memory; the refresh token is an HttpOnly cookie
 * the browser sends to `auth/*` only. On start-up `restore()` exchanges that cookie for a new access token
 * (so a reload keeps the user signed in), a timer refreshes shortly before expiry, and `refresh()` is
 * single-flight so concurrent 401s share one refresh; it is cancelled when the session ends meanwhile.
 * After sign-in or restore, the user's branches and the permissions of the active branch are loaded
 * (`me/branches`, `me/permissions`); switching branch reloads the permissions. A user holding a temporary
 * password gets none until they change it.
 *
 * Both are asked for one portal: the one the user chose (the sign-in tab, then the switch), remembered per user on
 * this device. The API answers for another when they do not hold it; that is not remembered as their choice.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly branchContext = inject(BranchContextService);
  private readonly badges = inject(NavBadgesService);
  private readonly activity = inject(UserActivity);

  private readonly session = signal<Session | null>(null);
  private readonly statusState = signal<AuthStatus>('unknown');
  private readonly grantedPermissions = signal<ReadonlySet<string>>(new Set());
  private readonly grantedIn = signal<string | null>(null);
  private readonly guardian = signal(false);
  private readonly activePortal = signal<Portal | null>(null);
  private readonly heldPortals = signal<readonly Portal[]>([]);
  private refreshInFlight: Observable<string> | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private recoveringBranch = false;
  /** The portal the user chose, as this tab knows it: another tab may store another one meanwhile. */
  private chosenPortal: { userId: string; portal: Portal } | null = null;
  private switchingPortal: { portal: Portal; result: Promise<PortalSwitch> } | null = null;
  /** Goes up when another portal opens or access is cleared: answers to earlier questions are then dropped. */
  private accessVersion = 0;
  private readonly sessionEnded = new Subject<void>();
  private endedSessions = 0;
  private signingOut = false;
  private leavingGuardianPortal: Promise<void> | null = null;
  private guardianPortalClosed = false;
  /** The page that is opened after it finds out by itself that nobody is signed in. */
  private restoring = false;

  private readonly end = signal<SessionEnd | null>(null);
  private readonly paused = signal(false);

  /** The session could not go on because the access of this guardian is paused. The sign-in page says so, until somebody signs in. */
  readonly isAccessPaused = this.paused.asReadonly();

  /** Null when nobody is signed in, or with an older API. */
  readonly sessionEnd = this.end.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly user = computed(() => this.session()?.user ?? null);
  /** Another set each time they are read, also with the same in it. */
  readonly permissions = this.grantedPermissions.asReadonly();
  /** The branch that `permissions` are of. While the user switches to another branch, that is still the one before. */
  readonly permissionsBranchId = this.grantedIn.asReadonly();
  /** Holds the Parent role, whatever else they hold. No permission says so: administrators hold every one. */
  readonly isGuardian = this.guardian.asReadonly();
  /** The portal the user works in: the branches and permissions are those of it. Null while not known. */
  readonly portal = this.activePortal.asReadonly();
  /** The portals the user's roles give them. */
  readonly portals = this.heldPortals.asReadonly();
  /** Only someone who is both staff and a guardian can switch. */
  readonly hasBothPortals = computed(() => this.heldPortals().length > 1);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.refreshTimer));
  }

  /** Nobody is signed in, because the Guardian portal is closed. */
  get isKeptOut(): boolean {
    return this.guardianPortalClosed;
  }

  /** Another number after each session that ends, to tell whether the current one is still the same. */
  get sessionNumber(): number {
    return this.endedSessions;
  }

  signIn(email: string, password: string): Observable<AuthUser> {
    return this.http
      .post<AuthResponse>(this.url('login'), { email, password }, { context: skipAuthRetry() })
      .pipe(
        map((response) => this.applySignIn(response)),
        tap((user) => this.choosePortal(user.id, 'staff')),
        switchMap((user) => from(this.loadAccess()).pipe(map(() => user))),
      );
  }

  /** Parent sign-in with a phone number and password. */
  signInWithPhone(phone: string, password: string): Observable<AuthUser> {
    return this.signInAt('login/phone', { phone, password });
  }

  /** Asks the API to send a one-time sign-in code to the phone (202 even for an unknown phone). */
  requestSignInCode(phone: string): Observable<void> {
    return this.http
      .post(this.url('login/phone/code'), { phone }, { context: skipAuthRetry() })
      .pipe(map(() => undefined));
  }

  /** Parent sign-in with the one-time code sent to the phone. */
  signInWithCode(phone: string, code: string): Observable<AuthUser> {
    return this.signInAt('login/phone/verify', { phone, code });
  }

  private signInAt(
    action: 'login/phone' | 'login/phone/verify',
    body: object,
  ): Observable<AuthUser> {
    return this.http.post<AuthResponse>(this.url(action), body, { context: skipAuthRetry() }).pipe(
      map((response) => this.applySignIn(response)),
      tap((user) => this.choosePortal(user.id, 'guardian')),
      switchMap((user) => from(this.loadAccess()).pipe(map(() => user))),
    );
  }

  /** Start-up: resumes the session from the refresh cookie if there is one. Never throws. */
  restore(): Promise<void> {
    this.guardianPortalClosed = false;
    this.restoring = true;
    return firstValueFrom(
      this.refresh().pipe(
        switchMap(() => from(this.loadAccess())),
        catchError((failure: unknown) => {
          if (!(failure instanceof RefreshDroppedError)) {
            this.clear();
          }
          return of(undefined);
        }),
        finalize(() => (this.restoring = false)),
      ),
    );
  }

  /**
   * Loads the user's branches, then the permissions of the active branch. Called after sign-in, restore and
   * a password change; a failure leaves the user with no permissions rather than signed out.
   */
  async loadAccess(): Promise<void> {
    const user = this.user();
    if (!user || user.mustChangePassword) {
      this.clearAccess();
      return;
    }
    const version = this.accessVersion;
    try {
      await this.reloadAccess(user.id);
    } catch {
      if (version === this.accessVersion) {
        this.clearPermissions();
      }
    }
    await this.leavingGuardianPortal;
  }

  /**
   * The API refused something because the Guardian portal is closed for everybody. Whoever works in the Staff portal stays
   * where they are: what asked for it deals with the refusal. Someone in the Guardian portal who is staff too goes on in the
   * Staff portal. For anyone else the session is put away here, so that nothing of the portal stays on the screen: the API
   * keeps it, and `restore()` takes it up again. The page that says so opens.
   */
  leaveGuardianPortal(): Promise<void> {
    if (this.session() && this.activePortal() === 'staff') {
      return Promise.resolve();
    }
    this.leavingGuardianPortal ??= this.leave().finally(() => (this.leavingGuardianPortal = null));
    return this.leavingGuardianPortal;
  }

  private async leave(): Promise<void> {
    const user = this.user();
    const isStarting = this.activePortal() === null;
    if (user) {
      this.clearAccess();
      // Not stored: it is what the closed portal leaves, not their choice.
      this.chosenPortal = { userId: user.id, portal: 'staff' };
      const session = this.sessionNumber;
      try {
        await this.reloadAccess(user.id);
      } catch {
        if (session === this.sessionNumber) {
          this.clear();
        }
      }
    }
    this.guardianPortalClosed = !this.session();
    if (this.session() && isStarting) {
      // They have not seen the portal yet: the page they asked for opens, in the Staff portal.
      this.notifications.warn('auth.guardianPortalClosed');
    } else if (!this.restoring) {
      void this.router.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
    }
  }

  /**
   * Works in another of the user's branches: its permissions replace the current ones. False when it is not
   * theirs, or when another portal opened meanwhile.
   */
  async switchBranch(branchId: string): Promise<boolean> {
    const user = this.user();
    if (!user || !this.branchContext.select(branchId)) {
      return false;
    }
    // Some of the menu's counts are those of the active branch.
    this.badges.clear();
    return this.loadPermissions(user.id);
  }

  /**
   * Works in the other portal: its branches and permissions replace the current ones, and it is remembered on this
   * device. Does not navigate. Going to another page before it is done gives it up: that page is of the current portal.
   */
  async switchPortal(portal: Portal): Promise<PortalSwitch> {
    if (this.switchingPortal?.portal === portal) {
      return this.switchingPortal.result;
    }
    const user = this.user();
    if (!user || !this.portals().includes(portal)) {
      return 'failed';
    }
    if (this.portal() === portal) {
      // The last choice counts: a switch away that is still loading is given up.
      this.switchingPortal = null;
      return 'switched';
    }
    const switching = { portal, result: Promise.resolve<PortalSwitch>('dropped') };
    this.switchingPortal = switching;
    const wanted = () => this.switchingPortal === switching;
    // Skipped: a link to the page already open. It too ends the navigation that asked for the switch.
    const leaves = this.router.events
      .pipe(filter((e) => e instanceof NavigationStart || e instanceof NavigationSkipped))
      .subscribe(() => {
        if (wanted()) {
          this.switchingPortal = null;
        }
      });
    switching.result = this.openPortal(user.id, portal, wanted).finally(() => leaves.unsubscribe());
    return switching.result;
  }

  /** Loads everything of `portal` before anything changes. `wanted` says whether the user still wants it. */
  private async openPortal(
    userId: string,
    portal: Portal,
    wanted: () => boolean,
  ): Promise<PortalSwitch> {
    // The active branch belongs to the portal being left, so it is not sent.
    const context = (branchId: string | null) => silentErrors().set(REQUEST_BRANCH_ID, branchId);
    try {
      const branches = await this.branchContext.fetch(userId, portal, context(null));
      if (!wanted()) {
        return 'dropped';
      }
      const access = await this.fetchAccess(portal, context(branches.activeBranchId));
      if (!wanted()) {
        return 'dropped';
      }
      // The API answers for the other portal when the role was removed meanwhile: there is no longer a switch.
      if (access.portal !== portal) {
        this.heldPortals.set(access.portals ?? []);
        return 'failed';
      }
      this.accessVersion++;
      this.branchContext.replace(branches);
      this.useAccess(access);
      this.choosePortal(userId, portal);
      this.badges.clear();
      return 'switched';
    } catch (error) {
      if (!wanted()) {
        return 'dropped';
      }
      return isApiError(error) && error.code === AUTH_ERROR.guardianPortalClosed
        ? 'closed'
        : 'failed';
    } finally {
      if (wanted()) {
        this.switchingPortal = null;
      }
    }
  }

  /**
   * The API refused the active branch (the user's role there was removed, or the branch was closed): reload
   * their branches and permissions, pick another branch, and open the current page again. Several requests
   * failing together recover once. A portal switch brings its own branches, so nothing is recovered during one.
   */
  async recoverBranch(): Promise<void> {
    if (this.recoveringBranch || this.switchingPortal || !this.session()) {
      return;
    }
    this.recoveringBranch = true;
    const version = this.accessVersion;
    try {
      this.branchContext.setActiveBranch(null);
      this.badges.clear();
      await this.loadAccess();
      if (version !== this.accessVersion) {
        return;
      }
      this.notifications.warn('layout.branchChanged');
      await openAgain(this.router);
    } finally {
      this.recoveringBranch = false;
    }
  }

  /** The profile changed (`PUT me`, image, password): keep the session, show the new values. */
  updateUser(user: AuthUser): void {
    this.session.update((s) => (s ? { ...s, user } : s));
  }

  /** After a timed token refresh: branches and roles may have changed since sign-in. */
  private async refreshPermissions(): Promise<void> {
    const user = this.user();
    if (!user || user.mustChangePassword) {
      return;
    }
    try {
      // A branch assigned or closed meanwhile appears in or leaves the switcher; the last choice is kept.
      await this.reloadAccess(user.id);
    } catch {
      // Keep the current set; the server still checks every request.
    }
  }

  /** The branches, then the permissions of the active one, unless they came too late to be used. */
  private async reloadAccess(userId: string): Promise<void> {
    const version = this.accessVersion;
    await this.branchContext.load(userId, this.wantedPortal(userId));
    if (version === this.accessVersion) {
      await this.loadPermissions(userId);
    }
  }

  /** False when the answer came too late to be used. */
  private async loadPermissions(userId: string): Promise<boolean> {
    const version = this.accessVersion;
    const access = await this.fetchAccess(this.wantedPortal(userId), silentErrors());
    if (version !== this.accessVersion) {
      return false;
    }
    this.useAccess(access);
    return true;
  }

  private fetchAccess(portal: Portal, context: HttpContext): Promise<Access> {
    return firstValueFrom(this.readAccess(portal, context));
  }

  private readAccess(portal: Portal, context: HttpContext): Observable<Access> {
    return this.http.get<Access>(`${this.config.apiBaseUrl}/v1/identity/me/permissions`, {
      params: { portal },
      context,
    });
  }

  private useAccess(access: Access): void {
    this.grantedPermissions.set(new Set(access.permissions));
    this.grantedIn.set(access.branchId);
    this.guardian.set(access.isGuardian ?? false);
    this.activePortal.set(access.portal ?? null);
    this.heldPortals.set(access.portals ?? []);
  }

  /**
   * The portal to ask for: the active one, so that a role given meanwhile moves nobody, and at first the user's last
   * choice on this device.
   */
  private wantedPortal(userId: string): Portal {
    const active = this.activePortal();
    if (active) {
      return active;
    }
    if (this.chosenPortal?.userId !== userId) {
      this.chosenPortal = { userId, portal: readPortal(userId) ?? 'staff' };
    }
    return this.chosenPortal.portal;
  }

  private choosePortal(userId: string, portal: Portal): void {
    this.chosenPortal = { userId, portal };
    writePortal(userId, portal);
  }

  /** No branches, permissions or portals, whatever is still loading. */
  private clearAccess(): void {
    this.accessVersion++;
    this.switchingPortal = null;
    this.branchContext.clear();
    this.clearPermissions();
    this.activePortal.set(null);
    this.heldPortals.set([]);
  }

  private clearPermissions(): void {
    this.grantedPermissions.set(new Set());
    this.guardian.set(false);
  }

  /**
   * A new access token from the refresh cookie. Concurrent callers share one request. When the session ends before the
   * answer, the request is cancelled and they get a `RefreshDroppedError`. Ignoring the answer would not do: the
   * browser would still store the cookie that comes with it, over that of the next person.
   *
   * The tabs of a browser share the cookie. When somebody else signed in in another tab, the answer is for them: the
   * session of this tab has ended.
   *
   * Each one tells the API how long ago the user last did something. Only that keeps the session from ending, not the
   * refresh, so it does not matter who asks for it.
   */
  refresh(): Observable<string> {
    this.refreshInFlight ??= this.sendRefresh();
    return this.refreshInFlight;
  }

  private sendRefresh(): Observable<string> {
    const dropped = this.sessionEnded.pipe(
      map((): never => {
        throw new RefreshDroppedError();
      }),
    );
    let activityAt: number | null = null;
    const request = () => {
      activityAt = this.activity.lastAt();
      const body =
        activityAt === null ? null : { idleSeconds: Math.floor((Date.now() - activityAt) / 1000) };
      return this.http.post<AuthResponse>(this.url('refresh'), body, {
        context: skipAuthRetry({ silent: true }),
      });
    };
    const sent: Observable<string> = merge(oneTabAtATime(request), dropped).pipe(
      take(1),
      map((response) => {
        const user = this.user();
        if (user && user.id !== response.user.id) {
          this.endSession();
          throw new RefreshDroppedError();
        }
        return this.apply(response, activityAt).accessToken;
      }),
      tap({
        error: (failure: unknown) =>
          this.paused.set(isApiError(failure) && failure.code === AUTH_ERROR.guardianAccessPaused),
      }),
      finalize(() => {
        // The next session may have sent its own meanwhile.
        if (this.refreshInFlight === sent) {
          this.refreshInFlight = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return sent;
  }

  /**
   * Ends the session on the server (best effort) and here, then goes to the sign-in page. Also the session that the closed
   * Guardian portal put away: its cookie would sign the next person in once the portal opens.
   */
  async signOut(): Promise<void> {
    if (this.session() || this.guardianPortalClosed) {
      this.signingOut = true;
      await firstValueFrom(
        this.http
          .post(this.url('logout'), null, { context: skipAuthRetry({ silent: true }) })
          .pipe(catchError(() => of(null))),
      );
      this.signingOut = false;
    }
    this.guardianPortalClosed = false;
    this.clear();
    await this.router.navigateByUrl(SIGN_IN_PATH);
  }

  /**
   * The server ended the session (signed out elsewhere, revoked, deactivated, expired): forget it, say so,
   * and send the user to sign in, coming back here afterwards. Not during a sign-out, which does this itself: the API
   * then refuses whatever is still running.
   */
  endSession(): void {
    if (!this.session() || this.signingOut || this.leavingGuardianPortal) {
      return;
    }
    this.clear();
    if (!this.paused()) {
      this.notifications.warn('auth.sessionEnded');
    }
    const returnUrl = this.router.url;
    void this.router.navigate([SIGN_IN_PATH], {
      queryParams: returnUrl && returnUrl !== '/' ? { returnUrl } : {},
    });
  }

  /**
   * What the user may do in another of their branches, in the portal they work in; the active branch stays. For a record of that branch,
   * which a link opened. Null asks for the whole organization, without what a role in one branch gives. Raises no message of its own.
   */
  permissionsIn(branchId: string | null): Observable<ReadonlySet<string>> {
    const context = silentErrors().set(REQUEST_BRANCH_ID, branchId);
    return this.readAccess(this.portal() ?? 'staff', context).pipe(
      map(({ permissions }) => new Set(permissions)),
    );
  }

  hasPermission(permission: string | readonly string[]): boolean {
    const required = typeof permission === 'string' ? [permission] : permission;
    const granted = this.grantedPermissions();
    return required.every((p) => granted.has(p));
  }

  /** True when the user holds at least one of `permissions` (menu entries leading to several pages). */
  hasPermissionAny(permissions: readonly string[]): boolean {
    const granted = this.grantedPermissions();
    return permissions.some((p) => granted.has(p));
  }

  /** Signing in is something the user did. */
  private applySignIn(response: AuthResponse): AuthUser {
    this.activity.mark();
    return this.apply(response, this.activity.lastAt()).user;
  }

  private apply(response: AuthResponse, toldActivityAt: number | null): Session {
    const session: Session = {
      accessToken: response.accessToken,
      expiresAt: Date.parse(response.expiresAt),
      user: response.user,
    };
    this.session.set(session);
    this.guardianPortalClosed = false;
    const now = Date.now();
    this.end.set(
      response.sessionEndsInSeconds === undefined
        ? null
        : {
            at: now + response.sessionEndsInSeconds * 1000,
            activityExtends: response.activityExtendsSession ?? true,
            learnedAt: now,
            toldActivityAt,
          },
    );
    this.statusState.set('authenticated');
    this.paused.set(false);
    this.scheduleRefresh(session.expiresAt);
    return session;
  }

  private clear(): void {
    clearTimeout(this.refreshTimer);
    this.endedSessions++;
    this.refreshInFlight = null;
    this.session.set(null);
    this.end.set(null);
    this.clearAccess();
    this.chosenPortal = null;
    this.badges.clear();
    this.statusState.set('anonymous');
    // Last: whoever waits for the refresh is told at once, and finds nobody signed in.
    this.sessionEnded.next();
  }

  private scheduleRefresh(expiresAt: number): void {
    clearTimeout(this.refreshTimer);
    const delay = Math.max(expiresAt - Date.now() - REFRESH_LEAD_MS, MIN_REFRESH_DELAY_MS);
    this.refreshTimer = setTimeout(() => {
      this.refresh()
        .pipe(
          // Roles may have changed since sign-in: the menu and guards follow without a reload.
          switchMap(() => from(this.refreshPermissions())),
          tap({
            error: (failure: unknown) => {
              if (!(failure instanceof RefreshDroppedError)) {
                this.endSession();
              }
            },
          }),
          catchError(() => of(null)),
        )
        .subscribe();
    }, delay);
  }

  private url(
    action:
      'login' | 'refresh' | 'logout' | 'login/phone' | 'login/phone/code' | 'login/phone/verify',
  ): string {
    return `${this.config.apiBaseUrl}/v1/identity/auth/${action}`;
  }
}

/**
 * Sends when no other tab is refreshing. The tabs share the cookie, and all of them refresh when the idle limit is near:
 * of three at once, the last would send a token that the API has already forgotten, and be signed out.
 */
function oneTabAtATime<T>(send: () => Observable<T>): Observable<T> {
  const locks = globalThis.navigator?.locks as LockManager | undefined;
  if (!locks) {
    return defer(send);
  }
  return new Observable<T>((subscriber) => {
    const waiting = new AbortController();
    let sent: Subscription | undefined;
    locks
      .request(
        REFRESH_LOCK,
        { signal: waiting.signal },
        () =>
          new Promise<void>((release) => {
            // Given at the moment it was given up.
            if (subscriber.closed) {
              release();
              return;
            }
            sent = defer(send)
              .pipe(finalize(() => release()))
              .subscribe(subscriber);
          }),
      )
      .catch((failure: unknown) => subscriber.error(failure));
    return () => {
      waiting.abort();
      sent?.unsubscribe();
    };
  });
}

function readPortal(userId: string): Portal | null {
  try {
    const stored = localStorage.getItem(PORTAL_STORAGE_PREFIX + userId);
    return stored === 'staff' || stored === 'guardian' ? stored : null;
  } catch {
    return null;
  }
}

function writePortal(userId: string, portal: Portal): void {
  try {
    localStorage.setItem(PORTAL_STORAGE_PREFIX + userId, portal);
  } catch {
    // Storage unavailable (private mode): the choice lasts until the page is reloaded.
  }
}
