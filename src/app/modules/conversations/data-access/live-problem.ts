import { Signal, computed, inject } from '@angular/core';
import { LiveConnection, LiveProblem } from './live-connection';

/** Why a screen may be out of date: the connection, or its last reload, did not work. Call in an injection context. */
export function liveProblem(reloads: { behind: Signal<boolean> }): Signal<LiveProblem | null> {
  const live = inject(LiveConnection);
  return computed(() => live.problem() ?? (reloads.behind() ? 'down' : null));
}
