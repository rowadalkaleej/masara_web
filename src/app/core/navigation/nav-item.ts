import { InjectionToken, Signal } from '@angular/core';
import { Portal } from '../auth/portal';

/** The groups of the main menu, in their order. Their headings are `nav.groups.<group>`. */
export const NAV_GROUPS = ['learning', 'specialEducation', 'organization', 'system'] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export interface NavItem {
  /** Translation key for the label. */
  labelKey: string;
  route: string;
  /** Where it stands in the main menu. Entries without a group stand above the groups: Home, and those of guardians. */
  group?: NavGroup;
  /** Other addresses that belong to this entry, with all below them: pages that no entry opens directly. */
  also?: readonly string[];
  /** Material Symbols name (outlined), e.g. 'manage_accounts'. */
  icon?: string;
  /** Hide the item unless the user holds all of these permissions. */
  permissions?: readonly string[];
  /** Hide the item unless the user holds at least one of these (a page several roles reach differently). */
  anyOf?: readonly string[];
  /** Hide the item unless the user holds all of these in the whole organization, and not only in the active branch. */
  organizationWide?: readonly string[];
  /** Also show the item to special education Supervisors; without permissions above, only to them. */
  supervisors?: boolean;
  /**
   * Also show the item to who holds one of these system roles in any branch (`teacher`); without permissions above, only
   * to them.
   */
  roles?: readonly string[];
  /** Hide the item in the other portal from someone who has both. Without it, the item is in both. */
  portal?: Portal;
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
  holdsOrganizationWide?: (permissions: readonly string[]) => boolean;
  isSupervisor: () => boolean;
  /** Whether they hold one of these system roles in any branch. */
  hasRole?: (systemKeys: readonly string[]) => boolean;
  /** The portal that decides which entries they see: only for someone with both, who switches between them. */
  portal?: () => Portal | null;
}

/** Whether a menu entry (main menu or a module's own menu) is shown to `viewer`. */
export function isNavVisible(
  item: Pick<
    NavItem,
    'permissions' | 'anyOf' | 'organizationWide' | 'supervisors' | 'roles' | 'portal'
  >,
  viewer: NavViewer,
): boolean {
  const portal = item.portal && viewer.portal?.();
  if (portal && portal !== item.portal) return false;
  if (item.supervisors && viewer.isSupervisor()) return true;
  if (item.roles && viewer.hasRole?.(item.roles)) return true;
  const guarded = [item.permissions, item.anyOf, item.organizationWide].some((p) => p?.length);
  if ((item.supervisors || item.roles) && !guarded) return false;
  return (
    (!item.permissions?.length || viewer.hasPermission(item.permissions)) &&
    (!item.anyOf?.length || viewer.hasPermissionAny(item.anyOf)) &&
    (!item.organizationWide?.length || !!viewer.holdsOrganizationWide?.(item.organizationWide))
  );
}

/** How much of `path` the route covers, in characters: 0 when the path is neither the route nor below it. */
function covered(route: string, path: string): number {
  return path === route || path.startsWith(`${route}/`) ? route.length : 0;
}

/**
 * The entry of the page at `url`: the one whose own or other address covers most of it, so that a page of `/students/scores` does
 * not light `/students` too. Its own address wins over an equally long other one, and else the first entry does.
 */
export function activeNavItem<T extends Pick<NavItem, 'route' | 'also'>>(
  items: readonly T[],
  url: string,
): T | null {
  const path = url.split(/[?#]/)[0];
  let best: T | null = null;
  let most = 0;
  for (const item of items) {
    const own = covered(item.route, path);
    const other = Math.max(0, ...(item.also ?? []).map((route) => covered(route, path)));
    const score = Math.max(own && own + 0.5, other);
    if (score > most) [best, most] = [item, score];
  }
  return best;
}

/** Each business module contributes its menu entries through this token (registered in app.config.ts). */
export const NAV_ITEMS = new InjectionToken<readonly (readonly NavItem[])[]>('NAV_ITEMS');
