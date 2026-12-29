import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. */
export const NOTIFICATIONS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.notificationTemplates',
    route: '/notifications/templates',
    group: 'system',
    portal: 'staff',
    icon: 'sms',
    permissions: ['notifications.templates.manage'],
  },
  {
    labelKey: 'nav.deliveries',
    route: '/notifications/deliveries',
    group: 'system',
    portal: 'staff',
    icon: 'outgoing_mail',
    permissions: ['notifications.deliveries.view'],
  },
];
