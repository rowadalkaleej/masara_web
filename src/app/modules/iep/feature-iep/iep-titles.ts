/** The ids of titles on the page of an IEP that take the focus when something leads there. */
export const ABOUT_TITLE = 'about-title';
export const ADD_OBJECTIVE_TITLE = 'add-objective-title';
export const CARRIED_OVER_TITLE = 'carried-over-title';
/** Of the card about the end of the IEP. It is there from the notice period on. */
export const END_TITLE = 'end-title';
export const PLACEMENT_TITLE = 'placement-title';
export const REVIEWS_TITLE = 'reviews-title';
export const SESSION_SERVICES_TITLE = 'session-services-title';
/** "My sessions" links to it. */
export const SESSIONS_TITLE = 'sessions-title';

/** Of a service, or of an entry of an optional section. */
export const partTitleId = (id: string): string => `part-${id}`;
