import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. */
export const NOTIFICATIONS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.notificationTemplates',
    route: '/notifications/templates',
    portal: 'staff',
    icon: 'sms',
    permissions: ['notifications.templates.manage'],
  },
  {
    labelKey: 'nav.deliveries',
    route: '/notifications/deliveries',
    portal: 'staff',
    icon: 'outgoing_mail',
    permissions: ['notifications.deliveries.view'],
  },
];
