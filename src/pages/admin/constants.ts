import { ui } from '../../lib/ui';

export const selectClass = `${ui.input} sm:w-auto bg-white dark:bg-gray-900 text-gray-900 dark:text-white`;

export const ACTION_LABELS: Record<string, string> = {
  suspend_account: 'Account suspended',
  reinstate_account: 'Account reinstated',
  report_status_changed: 'Report updated',
  ticket_status_changed: 'Ticket status changed',
  ticket_priority_changed: 'Ticket priority changed',
  ticket_reply: 'Ticket reply',
};
