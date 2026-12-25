import { EnvironmentProviders, inject, provideAppInitializer } from '@angular/core';
import { AuthService } from './auth.service';
import { IdleWatch } from './idle-watch';

/** Resumes the session from the refresh cookie before the first navigation, so guards know who is signed in. An idle
 * user is signed out from then on. */
export function provideAuth(): EnvironmentProviders {
  return provideAppInitializer(() => {
    inject(IdleWatch);
    return inject(AuthService).restore();
  });
}
