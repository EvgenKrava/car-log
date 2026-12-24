import type { Car, Reminder } from '@carlog/contracts';
import { dueReminders, type DueReminder } from './reminder';

export const NOTIFY_STALE_DAYS = 7;
export const NOTIFY_RENOTIFY_DAYS = 7;

export type NotifyCondition =
  | { carId: string; type: 'mileage'; daysStale: number }
  | ({ carId: string; type: 'reminder' } & DueReminder);

// A reminder's key carries its status, so "due soon" and "overdue" are announced
// separately, and one reminder never holds back another.
const keyOf = (c: NotifyCondition): string =>
  c.type === 'mileage' ? `${c.carId}#mileage` : `${c.carId}#${c.reminder.id}#${c.status}`;

// Whole-day difference, UTC-anchored (mirrors packages/domain/src/reminder.ts). Only the
// date part of either input is used, so a full ISO datetime (e.g. mileageUpdatedAt) works
// the same as a plain YYYY-MM-DD (e.g. a lastNotified entry).
export const daysBetween = (fromISO: string, toISO: string): number => {
  const from = Date.parse(`${fromISO.slice(0, 10)}T00:00:00.000Z`);
  const to = Date.parse(`${toISO.slice(0, 10)}T00:00:00.000Z`);
  return Math.floor((to - from) / 86_400_000);
};

// What's wrong with this car today? Pure: no I/O, no clock (today is injected), no crypto.
export function evaluateCarConditions(car: Car, reminders: Reminder[], today: string): NotifyCondition[] {
  const conditions: NotifyCondition[] = [];

  const daysStale = daysBetween(car.mileageUpdatedAt, today);
  if (daysStale > NOTIFY_STALE_DAYS) {
    conditions.push({ carId: car.id, type: 'mileage', daysStale });
  }

  for (const due of dueReminders(reminders, car.mileage, today)) {
    conditions.push({ carId: car.id, type: 'reminder', ...due });
  }

  return conditions;
}

// Which conditions actually fire today, given what we already sent?
//
// - at most one send per condition key (see keyOf) per calendar day
// - while a condition persists, re-send only every NOTIFY_RENOTIFY_DAYS
// - keys whose condition CLEARED are PRUNED from `nextLastNotified`
//
// "Cleared" is scoped to cars this call actually evaluated: a key is dropped only when
// its carId appears somewhere in `conditions` (so we know that car was evaluated this
// run) but the specific key isn't among them (so that particular
// condition is no longer true). A key whose carId doesn't appear in `conditions` at all
// is left untouched — callers only pass conditions for the cars in scope for this call
// (e.g. a subscription row's evaluated cars), and a key outside that scope (e.g. a
// deleted car) is not evidence of anything clearing.
export function decideNotifications(
  conditions: NotifyCondition[],
  lastNotified: Record<string, string>,
  today: string,
): { send: NotifyCondition[]; nextLastNotified: Record<string, string> } {
  const send: NotifyCondition[] = [];
  const nextLastNotified: Record<string, string> = { ...lastNotified };
  const scopedCarIds = new Set(conditions.map((c) => c.carId));
  const activeKeys = new Set(conditions.map(keyOf));

  for (const key of Object.keys(nextLastNotified)) {
    const carId = key.split('#')[0]!;
    if (scopedCarIds.has(carId) && !activeKeys.has(key)) delete nextLastNotified[key];
  }

  for (const cond of conditions) {
    const key = keyOf(cond);
    const last = lastNotified[key];
    if (last === undefined || daysBetween(last, today) >= NOTIFY_RENOTIFY_DAYS) {
      send.push(cond);
      nextLastNotified[key] = today;
    }
    // else: persisting, not due for re-notify — nextLastNotified already carries the
    // previous value forward via the initial spread copy.
  }

  return { send, nextLastNotified };
}
