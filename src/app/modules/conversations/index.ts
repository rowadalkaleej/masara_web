/**
 * Public API of the Conversations module.
 * Other modules may import only from '@modules/conversations', never from its internal folders.
 */
export { CONVERSATIONS_STUDENT_LINKS } from './conversations.extensions';
export { provideGuardianPresence } from './provide-guardian-presence';

/** Opens the dialog in which a guardian asks for a progress report. Loaded when it is needed: the app reads this file at its start. */
export const loadReportRequest = () =>
  import('./feature-report-request/open-report-request').then((m) => m.openReportRequest);
