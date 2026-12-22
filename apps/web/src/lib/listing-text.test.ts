import i18next, { type TFunction } from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { ShareSettingsSchema, type Car, type Event } from '@carlog/contracts';
import car from '../i18n/locales/uk/car.json';
import event from '../i18n/locales/uk/event.json';
import share from '../i18n/locales/uk/share.json';
import vehicle from '../i18n/locales/uk/vehicle.json';
import { buildListingText } from './listing-text';

const at = '2026-01-01T00:00:00.000Z';
const golf: Car = {
  id: 'a', ownerId: 'o', make: 'VW', model: 'Golf', year: 2018, mileage: 92000, fuelType: 'diesel', engineVolume: 1.6,
  nickname: 'Галя', vin: 'WVWZZZ1KZAW000001', licensePlate: 'AA1234BB',
  createdAt: at, updatedAt: at, mileageUpdatedAt: at, shared: true,
};
const entry = (over: Partial<Event>): Event => ({
  id: 'e', carId: 'a', ownerId: 'o', createdAt: at, updatedAt: at, date: '2024-02-01', mileage: 84000,
  cost: 3000, currency: 'UAH', category: 'brakes', notes: 'секрет', works: [], ...over,
});
const events = [entry({}), entry({ date: '2025-06-01', mileage: 0, category: 'oil_change' }), entry({ date: '2023-01-01' }), entry({ category: 'other' })];
const PRIVATE = ['WVWZZZ1KZAW000001', 'AA1234BB', 'Витрачено', 'Галя', 'секрет'];

describe('buildListingText', () => {
  let t: TFunction<['share', 'car', 'event', 'vehicle']>;
  beforeAll(async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'uk', resources: { uk: { car, event, share, vehicle } }, interpolation: { escapeValue: false } });
    t = i18n.getFixedT('uk', ['share', 'car', 'event', 'vehicle']);
  });
  const text = (settings: object, list = events, link?: string) =>
    buildListingText(golf, list, ShareSettingsSchema.parse(settings), { t, lang: 'uk', link }).replace(/\u00a0/g, ' ');

  it('names the car, the size of the history and the newest work of each kind', () => {
    const result = text({});
    expect(result).toContain('VW Golf, 2018\nДизель, 1,6 л\nПробіг: 92 000 км');
    expect(result).toContain('4 записи за 2023–2025');
    expect(result.match(/• /g)).toHaveLength(2);
    expect(result).toContain('Гальма: 1 лют. 2024');
    expect(result).toContain('на 84 000 км');
  });
  it('keeps private what the public page keeps private', () => {
    for (const secret of PRIVATE) expect(text({})).not.toContain(secret);
    const open = text({ vin: true, licensePlate: true, costs: true, notes: true });
    for (const shown of PRIVATE.slice(0, 3)) expect(open).toContain(shown);
    for (const never of PRIVATE.slice(3)) expect(open).not.toContain(never);
    expect(open).toContain('12 000 UAH');
  });
  it('has no address or site name unless a link is asked for', () => {
    expect(text({})).not.toMatch(/http|carlog/i);
    expect(text({}, events, 'https://x/s/a')).toContain('https://x/s/a');
  });
  it('says nothing about a history that is empty', () => {
    expect(text({}, [])).toBe('VW Golf, 2018\nДизель, 1,6 л\nПробіг: 92 000 км');
  });
});
