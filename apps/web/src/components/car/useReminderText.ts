import { useTranslation } from 'react-i18next';
import type { Car, Reminder } from '@carlog/contracts';
import { formatDate, formatNumber } from '../../i18n/format';
import { anchorSource, daysUntil, reminderStatus, todayISO, type ReminderStatus } from '../../lib/reminder-view';

export type ReminderText = {
  status: ReminderStatus;
  /** "9 days" or "8 500 km" until it is due, or how long it is overdue. */
  when: string;
  /** The due date and mileage themselves. */
  target: string;
};

// One wording of a reminder's urgency for the overview and the reminders tab.
export function useReminderText(reminder: Reminder, car: Car): ReminderText {
  const { t, i18n } = useTranslation(['reminders', 'vehicle']);
  const lang = i18n.language;
  const today = todayISO();
  const km = (value: number) => `${formatNumber(value, lang)}\u00a0${t('vehicle:mileageUnit')}`;
  const { dueDate, dueMileage } = reminder;

  let when = '';
  if (dueMileage !== undefined && anchorSource(reminder, car.mileage, today) === 'km') {
    const left = dueMileage - car.mileage;
    when = left > 0 ? km(left) : t('reminders:overdueBy', { value: km(-left) });
  } else if (dueDate !== undefined) {
    const days = daysUntil(today, dueDate);
    when = days > 0 ? t('reminders:daysLeft', { count: days })
      : days === 0 ? t('reminders:dueToday')
      : t('reminders:overdueDays', { count: -days });
  }

  return {
    status: reminderStatus(reminder, car.mileage, today),
    when,
    target: [
      dueDate !== undefined ? formatDate(`${dueDate}T00:00:00.000Z`, lang) : null,
      dueMileage !== undefined ? t('reminders:atMileage', { value: km(dueMileage) }) : null,
    ].filter(Boolean).join(' · '),
  };
}
