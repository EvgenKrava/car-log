import { describe, expect, it } from 'vitest';
import type { PublicCar } from '@carlog/contracts';
import { eventsByYear, ownLogUrl, partLabel, periodLabel } from './sale-page';
import { buildSalePdf } from './sale-pdf';

const event = (id: string, date: string): PublicCar['events'][number] => ({
  id, date, category: 'oil_change', mileage: 45000, cost: 0, currency: 'UAH',
  works: [{ description: 'Заміна оливи', parts: [{ name: 'Фільтр', brand: 'Mann', partNumber: 'W610', quantity: 2 }] }],
});
const car: PublicCar = {
  id: 'c1', make: 'Toyota', model: 'Corolla', year: 2020, fuelType: 'petrol', mileage: 45000,
  summary: { recordCount: 2, firstDate: '2024-01-01', lastDate: '2026-01-01', latest: [{ category: 'oil_change', date: '2026-01-01', mileage: 45000 }], spend: [] },
  events: [event('a', '2024-01-01'), event('b', '2026-01-01')],
};

describe('sale page helpers', () => {
  it('links to the landing in the reader\'s language', () => {
    expect(ownLogUrl('uk-UA')).toBe('https://onlytools.click/uk/carlog/?from=car-page');
    expect(ownLogUrl('de')).toBe('https://onlytools.click/carlog/?from=car-page');
  });
  it('labels the period and the parts', () => {
    expect(periodLabel(car.summary)).toBe('2024–2026');
    expect(periodLabel({ recordCount: 0, latest: [], spend: [] })).toBe('');
    expect(partLabel(car.events[0]!.works[0]!.parts[0]!)).toBe('Mann Фільтр (W610) ×2');
  });
  it('groups events by year, newest first', () => {
    expect(eventsByYear(car.events).map(([y, e]) => [y, e[0]?.id])).toEqual([['2026', 'b'], ['2024', 'a']]);
  });
});

describe('buildSalePdf', () => {
  const t = ((key: string) => key) as unknown as Parameters<typeof buildSalePdf>[1]['t'];
  it('leaves out what the owner did not share', () => {
    const json = JSON.stringify(buildSalePdf(car, { t, lang: 'uk', url: 'https://x/s/c1', today: '2026-12-22' }));
    expect(json).toContain('Заміна оливи');
    expect(json).toContain('https://x/s/c1');
    for (const label of ['car:vin', 'car:licensePlate', 'share:spent']) expect(json).not.toContain(label);
  });
});
