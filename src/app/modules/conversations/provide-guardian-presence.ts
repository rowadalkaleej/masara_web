import {
  EnvironmentProviders,
  Injector,
  computed,
  effect,
  inject,
  provideEnvironmentInitializer,
} from '@angular/core';
import { AuthService } from '@core';
import { CP } from './data-access/permissions';

/** After the code of the connection could not be loaded. Nobody is waiting for it. */
const LOAD_AGAIN_MS = 60_000;

/**
 * Whoever may be seen online is so anywhere in the app: a guardian keeps the live connection open from sign-in to
 * sign-out, on every screen. Its code is loaded only then, so it is not part of what everybody downloads first.
 */
export function provideGuardianPresence(
  load = () => import('./data-access/live-connection'),
): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const auth = inject(AuthService);
    const injector = inject(Injector);
    // By the role too: the permission is missing in the Staff portal, where a guardian stays online all the same.
    const isGuardian = computed(
      () => !!auth.user() && (auth.isGuardian() || auth.hasPermission(CP.myChildrenView)),
    );

    effect((onCleanup) => {
      if (!isGuardian()) return;
      let isOver = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let release: (() => void) | undefined;
      const open = () =>
        void load().then(
          ({ LiveConnection }) => {
            if (!isOver) release = injector.get(LiveConnection).keepOpen();
          },
          () => {
            if (!isOver) timer = setTimeout(open, LOAD_AGAIN_MS);
          },
        );
      open();
      onCleanup(() => {
        isOver = true;
        clearTimeout(timer);
        release?.();
      });
    });
  });
}
