import { EnvironmentProviders } from '@angular/core';
import { providePrimeNG } from 'primeng/config';
import { MasaraPreset } from './masara-preset';

/** PrimeNG with the Masara preset. Component CSS goes in its own cascade layer so our styles win. */
export function provideTheme(): EnvironmentProviders {
  return providePrimeNG({
    ripple: false,
    theme: {
      preset: MasaraPreset,
      options: {
        prefix: 'p',
        // The app is light-only; a selector that is never set keeps PrimeNG from following the OS.
        darkModeSelector: '.masara-dark-never',
        cssLayer: { name: 'primeng', order: 'theme, base, primeng, app' },
      },
    },
  });
}
