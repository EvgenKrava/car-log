import { daysBetween } from './notify';
import type { DueReminder } from './reminder';

/** How often a letter repeats while a reminder stays overdue. */
export const EMAIL_REPEAT_DAYS = 30;

/** `<carId>#<reminderId>` -> `<status>@<date of the last letter that listed it>`. */
export type EmailedMap = Record<string, string>;

const keyOf = ({ reminder }: DueReminder): string => `${reminder.carId}#${reminder.id}`;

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
