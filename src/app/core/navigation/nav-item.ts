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
  /** Also show the item to special education Supervisors; without permissions above, only to them. */
  supervisors?: boolean;
  /**
   * Hide the item unless this holds too, for what no permission says (who takes part in conversations). Called once,
   * in an injection context.
   */
  visible?: () => Signal<boolean>;
}

/** Who is looking at a menu: their permissions in the active branch, and whether they are a Supervisor. */
export interface NavViewer {
  hasPermission: (permissions: readonly string[]) => boolean;
  hasPermissionAny: (permissions: readonly string[]) => boolean;
  isSupervisor: () => boolean;
}

/** Whether a menu entry (main menu or a module's own menu) is shown to `viewer`. */
export function isNavVisible(
  item: Pick<NavItem, 'permissions' | 'anyOf' | 'supervisors'>,
  viewer: NavViewer,
): boolean {
  if (item.supervisors && viewer.isSupervisor()) return true;
  const guarded = !!item.permissions?.length || !!item.anyOf?.length;
  if (item.supervisors && !guarded) return false;
  return (
    (!item.permissions?.length || viewer.hasPermission(item.permissions)) &&
    (!item.anyOf?.length || viewer.hasPermissionAny(item.anyOf))
  );
}

/** Each business module contributes its menu entries through this token (registered in app.config.ts). */
export const NAV_ITEMS = new InjectionToken<readonly (readonly NavItem[])[]>('NAV_ITEMS');
