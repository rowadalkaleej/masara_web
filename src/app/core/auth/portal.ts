/**
 * One of the two sides of the app a person works in, by the kind of role they hold: `staff` (every role except Parent)
 * or `guardian` (the Parent role). Someone who holds both kinds switches between them.
 */
export type Portal = 'staff' | 'guardian';

/**
 * How a switch ended. `dropped`: the user went somewhere else, chose the current portal or signed out before it was
 * done, so there is nothing to tell them. `closed`: the Guardian portal is closed for everybody, which a page of its own
 * says. But after `switched` they are in the portal they were in.
 */
export type PortalSwitch = 'switched' | 'dropped' | 'failed' | 'closed';
