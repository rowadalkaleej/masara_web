import { Router } from '@angular/router';
import type { OpenTogether } from '../data-access/today.store';

/** The state of a navigation to a session that was started just before, on another page. The focus goes to the title then, which says that it runs. */
export const JUST_STARTED = { justStarted: true };

/** The state of one from the Today list, or from the session that runs in its place. The way back leads there then. */
export const FROM_TODAY = { fromToday: true };

/** Where a session is recorded: on its tab of the board of its group, or on its own page when it is in none. */
export const boardOf = (id: string, groupId: string | null) =>
  groupId
    ? { link: ['/iep/groups', groupId], queryParams: { session: id } }
    : { link: ['/iep/sessions', id], queryParams: {} };

/** Several that are open together have one board. */
export function boardOfAll({ groupId, sessions }: OpenTogether): ReturnType<typeof boardOf> {
  const board = boardOf(sessions[0].session.id, groupId);
  return sessions.length > 1 ? { ...board, queryParams: {} } : board;
}

/** Opens the board of a session that was started just now. `from` is `FROM_TODAY` or nothing. */
export function openBoard(
  router: Router,
  id: string,
  groupId: string | null,
  from: object = {},
): void {
  const { link, queryParams } = boardOf(id, groupId);
  void router.navigate(link, { queryParams, state: { ...JUST_STARTED, ...from } });
}

export const isFromToday = (router: Router): boolean =>
  !!router.currentNavigation()?.extras.state?.['fromToday'];

export const isJustStarted = (router: Router): boolean =>
  !!router.currentNavigation()?.extras.state?.['justStarted'];
