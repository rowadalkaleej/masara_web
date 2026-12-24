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
  /** Appoint and remove branch Supervisors, and nothing else about users or roles. */
  supervisorsAppoint: 'identity.supervisors.appoint',
  sessionsManage: 'identity.sessions.manage',
  securityEventsView: 'identity.security_events.view',
  auditView: 'audit.view',
} as const;
