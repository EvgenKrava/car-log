import type { PublicCar } from '@carlog/contracts';
import { formatNumber } from '../i18n/format';
import { currentLanguage } from '../i18n/resolve-language';

const LANDING_PREFIX = { en: '', uk: '/uk', ru: '/ru' } as const;

// Where a buyer goes to start their own log: the page that explains CarLog, in their
// language. `from` tells visits from shared cars apart from the rest.
export const ownLogUrl = (lng: string): string =>
  `https://onlytools.click${LANDING_PREFIX[currentLanguage(lng)]}/carlog/?from=car-page`;

export const carTitle = (car: Pick<PublicCar, 'make' | 'model'>): string => `${car.make} ${car.model}`;

/** "2021–2026", or one year; empty when there are no records. */
export function periodLabel({ firstDate, lastDate }: PublicCar['summary']): string {
  if (!firstDate || !lastDate) return '';
  const [from, to] = [firstDate.slice(0, 4), lastDate.slice(0, 4)];
  return from === to ? from : `${from}–${to}`;
}

export const spendLabel = (spend: PublicCar['summary']['spend'], lng: string): string =>
  spend.map((s) => `${formatNumber(s.total, lng)} ${s.currency}`).join(' + ');

export type PublicPart = PublicCar['events'][number]['works'][number]['parts'][number];

/** "Mann W610 filter ×2": what a buyer needs to recognise the part. */
export const partLabel = (p: PublicPart): string =>
  [p.brand, p.name, p.partNumber && `(${p.partNumber})`, p.quantity > 1 && `×${p.quantity}`].filter(Boolean).join(' ');

/** Newest first, grouped by year for the dividers. */
export function eventsByYear(events: PublicCar['events']): [string, PublicCar['events']][] {
  const groups = new Map<string, PublicCar['events']>();
  for (const e of [...events].sort((a, b) => b.date.localeCompare(a.date) || b.mileage - a.mileage)) {
    const year = e.date.slice(0, 4);
    groups.set(year, [...(groups.get(year) ?? []), e]);
  }
  return [...groups.entries()];
}
