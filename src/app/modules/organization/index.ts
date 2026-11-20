/**
 * Public API of the Organization module.
 * Other modules may import only from '@modules/organization', never from its internal folders.
 */
export { BranchPicker } from './ui/branch-picker';
export { UserPicker } from './ui/user-picker';
export type { BranchListItem, UserOption } from './data-access/models';
