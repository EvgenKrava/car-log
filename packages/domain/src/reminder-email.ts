import type { Reminder } from '@carlog/contracts';
import { daysBetween } from './notify';
import { reminderStatus } from './reminder';

/** How often a letter repeats while a reminder stays overdue. */
export const EMAIL_REPEAT_DAYS = 30;

export type DueReminder = { reminder: Reminder; status: 'overdue' | 'due_soon' };

/** `<carId>#<reminderId>` -> `<status>@<date of the last letter that listed it>`. */
export type EmailedMap = Record<string, string>;

const keyOf = ({ reminder }: DueReminder): string => `${reminder.carId}#${reminder.id}`;

export function dueReminders(reminders: Reminder[], carMileage: number, today: string): DueReminder[] {
  return reminders
    .map((reminder) => ({ reminder, status: reminderStatus(reminder, carMileage, today) }))
    .filter((d): d is DueReminder => d.status !== 'ok')
    .sort((a, b) => Number(b.status === 'overdue') - Number(a.status === 'overdue')
      || (a.reminder.dueDate ?? '9999-12-31').localeCompare(b.reminder.dueDate ?? '9999-12-31'));
}

// Letters are rarer than pushes, so an inbox never gets a weekly nag: one goes out when a
// reminder comes due soon, one when it becomes overdue, then monthly while it stays
// overdue. A letter lists everything due at that moment, so a send stamps every item.
// `due` must cover all of the owner's cars: keys missing from it are dropped as done.
export function decideReminderEmail(
  due: DueReminder[], emailed: EmailedMap, today: string,
): { send: boolean; nextEmailed: EmailedMap } {
  const send = due.some((d) => {
    const [status, date] = (emailed[keyOf(d)] ?? '').split('@');
    if (!date || status !== d.status) return true;
    return d.status === 'overdue' && daysBetween(date, today) >= EMAIL_REPEAT_DAYS;
  });
  const nextEmailed: EmailedMap = {};
  for (const d of due) nextEmailed[keyOf(d)] = send ? `${d.status}@${today}` : emailed[keyOf(d)]!;
  return { send, nextEmailed };
}
