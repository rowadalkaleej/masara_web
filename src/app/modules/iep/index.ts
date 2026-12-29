/**
 * Public API of the Iep module. Other modules may import only from '@modules/iep', never from its internal folders. The
 * link to a student's IEPs reaches the student file through a token in '@core', and so does the card for a guardian on a
 * child's page. The home page shows the Today list and the branch overview, and the day of the next session as this module writes it.
 */
export { IEP_MY_CHILD_CARDS, IEP_STUDENT_LINKS } from './iep.extensions';
export { IepDayPipe } from './ui/day-text';

/** The Today list, or the session that runs. Loaded when it is shown: the app reads this file at its start. It shows the texts of this module. */
export const loadToday = () => import('./feature-today/today').then((c) => c.Today);

/** The overview of a branch, for the Supervisors. Loaded when it is shown, with the texts of this module, like the Today list. */
export const loadOverview = () => import('./feature-overview/overview').then((c) => c.Overview);
