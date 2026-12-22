import type { Event } from '@carlog/contracts';

export type Spend = {
  currency: string;
  total: number;
  // Every year from the first recorded cost to the current one, oldest first; a year
  // without costs stays in as 0 so the bars keep an honest time axis.
  years: { year: string; value: number }[];
  // The history mixes currencies, so these figures cover only the main one.
  mixed: boolean;
};

const MAX_YEARS = 5;

// Yearly spend in the currency most of the money went through.
export function spendByYear(events: Pick<Event, 'date' | 'cost' | 'currency'>[], today: string): Spend | null {
  const byCurrency = new Map<string, number>();
  for (const e of events) if (e.cost > 0) byCurrency.set(e.currency, (byCurrency.get(e.currency) ?? 0) + e.cost);
  const main = [...byCurrency.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!main) return null;
  const [currency, total] = main;

  const byYear = new Map<number, number>();
  for (const e of events) {
    if (e.cost > 0 && e.currency === currency) {
      const y = Number(e.date.slice(0, 4));
      byYear.set(y, (byYear.get(y) ?? 0) + e.cost);
    }
  }
  const last = Math.max(Number(today.slice(0, 4)), ...byYear.keys());
  const first = Math.max(Math.min(...byYear.keys()), last - MAX_YEARS + 1);
  const years = Array.from({ length: last - first + 1 }, (_, i) => ({
    year: String(first + i), value: byYear.get(first + i) ?? 0,
  }));
  return { currency, total, years, mixed: byCurrency.size > 1 };
}

// The sum shown beside a year heading; null when that year has no costs or mixes currencies.
export function singleCurrencyTotal(events: Pick<Event, 'cost' | 'currency'>[]): { value: number; currency: string } | null {
  const paid = events.filter((e) => e.cost > 0);
  const currency = paid[0]?.currency;
  if (currency === undefined || paid.some((e) => e.currency !== currency)) return null;
  return { value: paid.reduce((n, e) => n + e.cost, 0), currency };
}
