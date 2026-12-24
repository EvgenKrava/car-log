import type { Car } from '@carlog/contracts';
import type { DueReminder } from '@carlog/domain';

export type PushPayload = { title: string; body: string; url: string };

// Server-side copy table, NOT an i18n framework: three languages, plain constants. The
// notify worker has no browser i18n context, and pulling in a full i18n library for two
// push-notification strings would be overkill.
export type Lang = 'uk' | 'ru' | 'en';
export const pick = (lang: Lang, t: Record<Lang, string>): string => t[lang];

export const carName = (car: Car): string => car.nickname || `${car.make} ${car.model}`;

const mileageBody = (daysStale: number, lang: Lang): string =>
  pick(lang, {
    uk: `Пробіг не оновлювався ${daysStale} дн. Торкніться, щоб оновити.`,
    ru: `Пробег не обновлялся ${daysStale} дн. Нажмите, чтобы обновить.`,
    en: `Odometer not updated in ${daysStale} days. Tap to update.`,
  });

// Whole days between two YYYY-MM-DD (or ISO datetime) dates, UTC-anchored — same
// convention as packages/domain/src/notify.ts. Positive = dueDate is in the future.
export const daysUntil = (today: string, dueDate: string): number => {
  const from = Date.parse(`${today.slice(0, 10)}T00:00:00.000Z`);
  const to = Date.parse(`${dueDate.slice(0, 10)}T00:00:00.000Z`);
  return Math.round((to - from) / 86_400_000);
};

// "In N km" / "N km overdue" — km ≤ 0 means the due mileage has already passed.
export const kmTargetBody = (n: number, lang: Lang): string => {
  if (n <= 0) return pick(lang, { uk: `Прострочено на ${-n} км`, ru: `Просрочено на ${-n} км`, en: `${-n} km overdue` });
  return pick(lang, { uk: `За ${n} км`, ru: `Через ${n} км`, en: `In ${n} km` });
};

// "In N days" / "N days overdue" — mirrors kmTargetBody; days ≤ 0 means today >= dueDate.
export const dateTargetBody = (n: number, lang: Lang): string => {
  if (n <= 0) return pick(lang, { uk: `Прострочено на ${-n} дн.`, ru: `Просрочено на ${-n} дн.`, en: `${-n} days overdue` });
  return pick(lang, { uk: `За ${n} дн.`, ru: `Через ${n} дн.`, en: `In ${n} days` });
};

/** Every target the reminder has: "In 5 days · 200 km overdue". */
export const whenText = ({ reminder }: DueReminder, car: Car, lang: Lang, today: string): string => {
  const parts: string[] = [];
  if (reminder.dueDate !== undefined) {
    const days = daysUntil(today, reminder.dueDate);
    parts.push(days === 0 ? pick(lang, { uk: 'Сьогодні', ru: 'Сегодня', en: 'Today' }) : dateTargetBody(days, lang));
  }
  if (reminder.dueMileage !== undefined) parts.push(kmTargetBody(reminder.dueMileage - car.mileage, lang));
  return parts.join(' · ');
};

export const mileagePush = (daysStale: number, car: Car, lang: Lang): PushPayload => ({
  title: `🚗 ${carName(car)}`,
  body: mileageBody(daysStale, lang),
  url: `/cars/${car.id}?odometer=1`,
});

// Push services cap a payload at about 4 KB, and phones show only a few lines anyway.
const MAX_LISTED = 5;

/** One push for everything that came up on a car today. `due` is not empty. */
export function remindersPush(due: DueReminder[], car: Car, lang: Lang, today: string): PushPayload {
  const url = `/cars/${car.id}?tab=reminders`;
  if (due.length === 1) return { title: `🔧 ${due[0]!.reminder.title}`, body: whenText(due[0]!, car, lang, today), url };
  const lines = due.slice(0, MAX_LISTED).map((d) => `${d.reminder.title}: ${whenText(d, car, lang, today)}`);
  if (due.length > MAX_LISTED) lines.push('…');
  return { title: `🔧 ${carName(car)}`, body: lines.join('\n'), url };
}
