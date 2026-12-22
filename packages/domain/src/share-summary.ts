import type { Event, EventCategory, PublicSummary } from '@carlog/contracts';
import { sumSpend } from './event-queries';

// 'other' says nothing about the car's condition, so it never makes the "last done" list.
const isTelling = (category: EventCategory): boolean => category !== 'other';

/** Headline facts of a service history, as shown to someone who is about to buy the car. */
export function summarizeHistory(events: Event[], options: { includeCosts: boolean }): PublicSummary {
  const newestFirst = [...events].sort((a, b) => b.date.localeCompare(a.date) || b.mileage - a.mileage);
  const latest = new Map<EventCategory, PublicSummary['latest'][number]>();
  for (const { category, date, mileage } of newestFirst) {
    if (isTelling(category) && !latest.has(category)) latest.set(category, { category, date, mileage });
  }
  return {
    recordCount: events.length,
    firstDate: newestFirst.at(-1)?.date,
    lastDate: newestFirst[0]?.date,
    latest: [...latest.values()],
    spend: options.includeCosts ? sumSpend(events, {}).totals.filter((t) => t.total > 0) : [],
  };
}
