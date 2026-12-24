import { InjectionToken, Signal } from '@angular/core';

export interface NavItem {
  /** Translation key for the label. */
  labelKey: string;
  route: string;
  /** Material Symbols name (outlined), e.g. 'manage_accounts'. */
  icon?: string;
  /** Hide the item unless the user holds all of these permissions. */
  permissions?: readonly string[];
  /** Hide the item unless the user holds at least one of these (a page several roles reach differently). */
  anyOf?: readonly string[];
  /**
   * Hide the item unless this holds too, for what no permission says (who takes part in conversations). Called once,
   * in an injection context.
   */
  visible?: () => Signal<boolean>;
}

/** Each business module contributes its menu entries through this token (registered in app.config.ts). */
export const NAV_ITEMS = new InjectionToken<readonly (readonly NavItem[])[]>('NAV_ITEMS');
