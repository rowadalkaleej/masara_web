/** The signed-in user, as returned by the Identity API (`GET me` and every sign-in/refresh). */
export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  preferredLanguage: string | null;
  hasProfileImage: boolean;
  mustChangePassword: boolean;
  fullNameEn?: string | null;
}

/** Body of `POST auth/login` and `POST auth/refresh`. The refresh token travels only in its HttpOnly cookie. */
export interface AuthResponse {
  accessToken: string;
  expiresAt: string;
  user: AuthUser;
  /** Until the session ends when the user does nothing. An older API leaves this and the next one out. */
  sessionEndsInSeconds?: number;
  /** False when it ends then whatever the user does. */
  activityExtendsSession?: boolean;
}

/** Error codes the Identity API returns from sign-in and refresh. */
export const AUTH_ERROR = {
  invalidCredentials: 'auth.invalid_credentials',
  lockedOut: 'auth.locked_out',
  inactive: 'auth.inactive',
  guardianAccessPaused: 'auth.guardian_access_paused',
  sessionExpired: 'auth.session_expired',
  refreshReused: 'auth.refresh_reused',
  /** Also of every other request to the Guardian portal while it is closed for everybody. */
  guardianPortalClosed: 'identity.guardian_portal.closed',
} as const;
