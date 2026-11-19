import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * PrimeNG theme matching the admin prototype: classic ERP look, navy primary (#264089, ink #1B2F6B),
 * 6 px radii, 36 px controls, solid white surfaces on #F2F4F7. Light only: no dark-mode selector is
 * ever applied (see provide-theme.ts).
 */
export const MasaraPreset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '4px', sm: '6px', md: '6px', lg: '8px', xl: '12px' },
  },
  semantic: {
    // Navy scale: 500 is the brand color #264089, 600 its ink #1B2F6B.
    primary: {
      50: '#f0f3fa',
      100: '#e6ebf7',
      200: '#c5d0ec',
      300: '#9aacdb',
      400: '#6a82c4',
      500: '#264089',
      600: '#1b2f6b',
      700: '#142352',
      800: '#0e1838',
      900: '#080e22',
      950: '#080e22',
    },
    formField: {
      paddingX: '0.75rem',
      paddingY: '0.4375rem',
      borderRadius: '6px',
    },
    colorScheme: {
      light: {
        surface: {
          0: '#ffffff',
          50: '#f8f9fb',
          100: '#f2f4f7',
          200: '#e2e7ec',
          300: '#cbd3dc',
          400: '#9aa5b1',
          500: '#5a6675',
          600: '#47525e',
          700: '#3f4a57',
          800: '#2a333d',
          900: '#16202a',
          950: '#0c1218',
        },
        primary: {
          color: '#264089',
          contrastColor: '#ffffff',
          hoverColor: '#1b2f6b',
          activeColor: '#142352',
        },
        formField: {
          borderColor: '{surface.300}',
          hoverBorderColor: '{surface.400}',
          focusBorderColor: '#264089',
          color: '{surface.900}',
        },
      },
    },
  },
});
