/**
 * Public API of the Education module.
 * Other modules may import only from '@modules/education', never from its internal folders.
 */
export { timeOffKinds } from './data-access/time-off';
export { EDUCATION_DEFINITION_TYPES } from './education.types';

/**
 * The service that opens the dialog to add a Day off or an absence. Loaded when it is needed: the app reads this file at its start. It
 * shows the texts of this module.
 */
export const loadTimeOffAdder = () =>
  import('./feature-scheduling/time-off-adder').then((c) => c.TimeOffAdder);
