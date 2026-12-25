/**
 * One of the two sides of the app a person works in, by the kind of role they hold: `staff` (every role except Parent)
 * or `guardian` (the Parent role). Someone who holds both kinds switches between them.
 */
export type Portal = 'staff' | 'guardian';
