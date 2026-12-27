/**
 * Public API of the Iep module. Other modules may import only from '@modules/iep', never from its internal folders. The
 * link to a student's IEPs reaches the student file through a token in '@core', and so does the card for a guardian on a
 * child's page.
 */
export { IEP_MY_CHILD_CARDS, IEP_STUDENT_LINKS } from './iep.extensions';
