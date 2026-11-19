/** Identity permission codes, as the API's catalog names them. */
export const P = {
  usersView: 'identity.users.view',
  usersCreate: 'identity.users.create',
  usersUpdate: 'identity.users.update',
  usersActivate: 'identity.users.activate',
  usersResetPassword: 'identity.users.reset_password',
  rolesView: 'identity.roles.view',
  rolesManage: 'identity.roles.manage',
  accessAssign: 'identity.access.assign',
  sessionsManage: 'identity.sessions.manage',
  securityEventsView: 'identity.security_events.view',
  auditView: 'audit.view',
} as const;
