import type { Car, Event, EventCategory, ShareSettings } from '@carlog/contracts';
import type { TFunction } from 'i18next';
import { formatDate, formatNumber } from '../i18n/format';
import { carTitle, periodLabel, spendLabel } from './sale-page';

type ListingOptions = {
  t: TFunction<['share', 'car', 'event', 'vehicle']>;
  lang: string;
  /** Left out on sites that do not allow links in a listing. */
  link?: string;
};

/**
 * Text for a sale listing. Shows no more than the car's public page does under the same
 * settings (apps/api/src/to-public-car.ts): the VIN, plate and costs only when switched on.
 * The app's name stays out of it: auto.ria forbids names of other sites as well as links.
 */
export function buildListingText(car: Car, events: Event[], show: ShareSettings, { t, lang, link }: ListingOptions): string {
  const km = (value: number) => `${formatNumber(value, lang)} ${t('vehicle:mileageUnit')}`;
  const newestFirst = [...events].sort((a, b) => b.date.localeCompare(a.date) || b.mileage - a.mileage);

  // As on the public page: the newest record of each category, except 'other', which says nothing.
  const latest = new Map<EventCategory, Event>();
  for (const e of newestFirst) if (e.category !== 'other' && !latest.has(e.category)) latest.set(e.category, e);

  const spend = new Map<string, number>();
  if (show.costs) for (const e of events) if (e.cost > 0) spend.set(e.currency, (spend.get(e.currency) ?? 0) + e.cost);

  const about = [
    `${carTitle(car)}, ${car.year}`,
    [
      car.fuelType === 'other' ? '' : t(`car:fuelType_${car.fuelType}`),
      car.engineVolume ? t('vehicle:litres', { value: formatNumber(car.engineVolume, lang) }) : '',
    ].filter(Boolean).join(', '),
    car.mileage > 0 ? `${t('car:mileage')}: ${km(car.mileage)}` : '',
    show.vin && car.vin ? `${t('car:vin')}: ${car.vin}` : '',
    show.licensePlate && car.licensePlate ? `${t('car:licensePlate')}: ${car.licensePlate}` : '',
  ];
  const history = events.length ? [
    t('share:listingRecords', {
      count: events.length,
      period: periodLabel({ recordCount: events.length, latest: [], spend: [], firstDate: newestFirst.at(-1)?.date, lastDate: newestFirst[0]?.date }),
    }),
    spend.size ? `${t('share:spent')}: ${spendLabel([...spend].map(([currency, total]) => ({ currency, total })), lang)}` : '',
  ] : [];
  const lastDone = latest.size ? [
    `${t('share:latestTitle')}:`,
    ...[...latest.values()].map((e) => {
      const at = e.mileage > 0 ? ` ${t('share:atMileage', { mileage: km(e.mileage) })}` : '';
      return `• ${t(`event:category_${e.category}`)}: ${formatDate(`${e.date}T00:00:00.000Z`, lang)}${at}`;
    }),
  ] : [];
  const closing = link ? [t('share:listingFull', { link })] : events.length ? [t('share:listingAsk')] : [];

  return [about, history, lastDone, closing]
    .map((lines) => lines.filter(Boolean).join('\n'))
    .filter(Boolean)
    .join('\n\n');
}
