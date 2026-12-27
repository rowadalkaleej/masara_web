import { ApiError } from '@core';
import { iepErrorKey } from './iep.store';

/** Why a session does not start, with what the API says beside the code. */
export interface StartRefusal {
  key: string;
  /** Only when a Room is busy. */
  roomName: string | null;
  /** The other session. Only for who may record that one. */
  runningSessionId: string | null;
}

const BUSY = /^iep\.sessions\.(student|teacher|room)_busy$/;

/** Null when it is something else than that somebody or the Room is busy. */
export function busyRefusalOf({
  code,
  args,
}: Pick<ApiError, 'code' | 'args'>): StartRefusal | null {
  if (!BUSY.test(code)) return null;
  return {
    key: iepErrorKey({ status: 409, code })!,
    roomName: (args?.['roomName'] as string | undefined) ?? null,
    runningSessionId: (args?.['runningSessionId'] as string | undefined) ?? null,
  };
}
