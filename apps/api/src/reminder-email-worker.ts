import { UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import {
  decideReminderEmail, dueReminders, type CarRepository, type DueReminder, type ReminderRepository,
} from '@carlog/domain';
import type { EmailSender } from './email-sender';
import type { EmailSubscriptionRecord, EmailSubscriptionRepository } from './email-subscription-repository';
import type { PushSubscriptionRepository } from './push-subscription-repository';
import { reminderEmail, type CarSection } from './reminder-email-copy';

export type ReminderEmailDeps = {
  emailSubs: EmailSubscriptionRepository;
  pushSubs: Pick<PushSubscriptionRepository, 'hasAny'>;
  cars: Pick<CarRepository, 'listByOwner'>;
  reminders: Pick<ReminderRepository, 'listByCar'>;
  emailSender: EmailSender;
  verifiedEmail: (username: string) => Promise<string | null>;
  webOrigin: string;
  outOfTime: () => boolean;
};

async function processOwner(deps: ReminderEmailDeps, row: EmailSubscriptionRecord, today: string): Promise<void> {
  // Letters are for people push does not reach.
  if (await deps.pushSubs.hasAny(row.ownerId)) return;

  const sections: CarSection[] = [];
  const allDue: DueReminder[] = [];
  for (const car of await deps.cars.listByOwner(row.ownerId)) {
    const due = dueReminders(await deps.reminders.listByCar(row.ownerId, car.id), car.mileage, today);
    if (due.length === 0) continue;
    sections.push({ car, due });
    allDue.push(...due);
  }

  const { send, nextEmailed } = decideReminderEmail(allDue, row.emailed, today);
  if (send) {
    let to: string | null;
    try {
      to = await deps.verifiedEmail(row.username);
    } catch (err) {
      if (!(err instanceof UserNotFoundException)) throw err;
      await deps.emailSubs.delete(row.ownerId); // the Only Tools account no longer exists
      return;
    }
    if (!to) return;
    await deps.emailSender.send(to, reminderEmail(sections, row.lang, today, deps.webOrigin));
  }
  if (send || Object.keys(nextEmailed).length !== Object.keys(row.emailed).length) {
    await deps.emailSubs.saveEmailed(row.ownerId, nextEmailed);
  }
}

// One letter per owner covering all their cars. A failure for one owner never stops the
// rest, and nothing is recorded as sent for them, so tomorrow's run tries again.
export async function runReminderEmails(deps: ReminderEmailDeps, today: string): Promise<void> {
  const rows = await deps.emailSubs.listAll();
  for (const [i, row] of rows.entries()) {
    if (deps.outOfTime()) {
      console.warn('reminder emails: time budget exceeded, skipping remaining owners', rows.length - i);
      return;
    }
    try {
      await processOwner(deps, row, today);
    } catch (err) {
      console.error('reminder emails: owner failed', row.ownerId, err);
    }
  }
}
