import { IepSession } from './session-models';

/** The least time to wait, for a clock that differs from that of the API. */
const SOON = 30_000;

/**
 * How long it is until this session was left open too long, which is at twice its planned length. Only the API says that it is so: then it is time
 * to ask.
 */
export function untilLeftOpen(
  runningSince: string,
  { minutes }: Pick<IepSession, 'minutes'>,
): number {
  return Math.max(Date.parse(runningSince) + 2 * minutes * 60_000 - Date.now(), SOON);
}
