import { ApiError } from '@core';
import { CONFLICT, iepErrorKey } from './iep.store';

/** Why a step out of Planned was refused, with what the API says beside the code. */
export interface StartRefusal {
  code: string;
  key: string;
  /** Only when a Room is busy. */
  roomName: string | null;
  /** The other session. Only for who may record that one. */
  runningSessionId: string | null;
  /** Whom of a group it is about. Null for a single session, and when it is about all of them. */
  studentId: string | null;
}

const NOT_YOURS = 'iep.sessions.not_yours';
const BUSY = /^iep\.sessions\.(student|teacher|room)_busy$/;

/** The student, who holds the session or its Room is in another running session. The Today list has the same codes in `blockedBy`. */
export const isBusyCode = (code: string): boolean => BUSY.test(code);

/** The key is null when the user has been told already. */
export function startRefusalOf({
  status,
  code,
  args,
}: Pick<ApiError, 'status' | 'code' | 'args'>): Omit<StartRefusal, 'key'> & {
  key: string | null;
} {
  return {
    code,
    key: code === CONFLICT ? 'iep.sessions.conflict' : iepErrorKey({ status, code }),
    roomName: (args?.['roomName'] as string | undefined) ?? null,
    runningSessionId: (args?.['runningSessionId'] as string | undefined) ?? null,
    studentId: (args?.['studentId'] as string | undefined) ?? null,
  };
}

/** The same for the start of a group. Who may no longer record all of it hears who can start it. */
export function groupRefusalOf(error: ApiError): ReturnType<typeof startRefusalOf> {
  const refusal = startRefusalOf(error);
  return error.code === NOT_YOURS ? { ...refusal, key: 'iep.group.notYours' } : refusal;
}

/** What the Today list knows before anybody presses. The Room that is busy is that of the session. */
export const blockedOf = (code: string, room: { name: string } | null): StartRefusal => ({
  code,
  // The list has this one only of a group.
  key: code === NOT_YOURS ? 'iep.group.notYours' : iepErrorKey({ status: 409, code })!,
  roomName: room?.name ?? null,
  runningSessionId: null,
  studentId: null,
});
