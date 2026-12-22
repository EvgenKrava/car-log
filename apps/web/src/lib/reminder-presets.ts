import type { CreateReminderInput, EventCategory, Reminder } from '@carlog/contracts';

// Ready-made reminders offered as chips. A tap opens the form already filled in, so the
// person only checks the numbers and saves. Titles are translated (reminders:preset_<key>).
export const REMINDER_PRESET_KEYS = ['oil', 'insurance', 'tires', 'inspection', 'brakeFluid'] as const;
export type ReminderPresetKey = (typeof REMINDER_PRESET_KEYS)[number];

type PresetRule = {
  category: EventCategory;
  /** Months from today to the first due date; undefined = the person must enter the date. */
  inMonths?: number;
  /** Kilometres from the current odometer to the first due mileage. */
  inKm?: number;
  repeatMonths?: number;
  repeatKm?: number;
  /** Fixed day-and-month dates (MM-DD); the first one after today is used. */
  seasonal?: readonly string[];
};

const RULES: Record<ReminderPresetKey, PresetRule> = {
  oil: { category: 'oil_change', inMonths: 12, inKm: 10_000, repeatMonths: 12, repeatKm: 10_000 },
  // A policy ends on its own date, so there is no honest default: the form asks for it.
  insurance: { category: 'other', repeatMonths: 12 },
  // Seasonal tyre swap twice a year, six months apart.
  tires: { category: 'tires', seasonal: ['04-15', '10-15'], repeatMonths: 6 },
  inspection: { category: 'inspection', inMonths: 12, inKm: 15_000, repeatMonths: 12, repeatKm: 15_000 },
  brakeFluid: { category: 'brakes', inMonths: 24, repeatMonths: 24 },
};

/** `today` plus whole months, clamped to the last day of a shorter month (31 Jan + 1 = 28/29 Feb). */
export function addMonthsISO(today: string, months: number): string {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return first.toISOString().slice(0, 10);
}

/** The first of the MM-DD dates that falls strictly after `today`. */
export function nextSeasonalISO(today: string, dates: readonly string[]): string {
  const year = Number(today.slice(0, 4));
  const candidates = [year, year + 1].flatMap((y) => dates.map((md) => `${y}-${md}`)).sort();
  return candidates.find((c) => c > today) as string;
}

export function buildReminderPreset(
  key: ReminderPresetKey, title: string, carMileage: number, today: string,
): CreateReminderInput {
  const rule = RULES[key];
  const dueDate = rule.seasonal
    ? nextSeasonalISO(today, rule.seasonal)
    : rule.inMonths !== undefined ? addMonthsISO(today, rule.inMonths) : undefined;
  return {
    title,
    category: rule.category,
    ...(dueDate !== undefined ? { dueDate } : {}),
    ...(rule.inKm !== undefined ? { dueMileage: carMileage + rule.inKm } : {}),
    ...(rule.repeatMonths !== undefined ? { repeatMonths: rule.repeatMonths } : {}),
    ...(rule.repeatKm !== undefined ? { repeatKm: rule.repeatKm } : {}),
  };
}

const norm = (s: string): string => s.trim().toLowerCase();

/** Presets the car does not have yet (matched by title, in any of the given translations). */
export function availablePresets(
  reminders: readonly Pick<Reminder, 'title'>[], titlesOf: (key: ReminderPresetKey) => readonly string[],
): ReminderPresetKey[] {
  const taken = new Set(reminders.map((r) => norm(r.title)));
  return REMINDER_PRESET_KEYS.filter((key) => !titlesOf(key).some((title) => taken.has(norm(title))));
}
