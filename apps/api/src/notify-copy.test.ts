import { describe, expect, it } from 'vitest';
import type { Car, Reminder } from '@carlog/contracts';
import type { DueReminder } from '@carlog/domain';
import { mileagePush, remindersPush } from './notify-copy';

const car = (over: Partial<Car> = {}): Car => ({
  id: '11111111-1111-4111-8111-111111111111',
  ownerId: 'u1',
  make: 'VW',
  model: 'Golf',
  year: 2018,
  mileage: 50000,
  fuelType: 'diesel',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  mileageUpdatedAt: '2026-08-01T00:00:00.000Z',
  shared: false,
  ...over,
});

describe('mileagePush', () => {
  it('titles with the nickname when present (en)', () => {
    const result = mileagePush(8, car({ nickname: 'Галя' }), 'en');
    expect(result.title).toBe('🚗 Галя');
    expect(result.body).toBe('Odometer not updated in 8 days. Tap to update.');
    expect(result.url).toBe(`/cars/${car().id}?odometer=1`);
  });

  it('titles with make+model when no nickname (uk)', () => {
    const result = mileagePush(8, car({ nickname: undefined }), 'uk');
    expect(result.title).toBe('🚗 VW Golf');
    expect(result.body).toBe('Пробіг не оновлювався 8 дн. Торкніться, щоб оновити.');
  });
});

describe('remindersPush', () => {
  const due = (over: Partial<Reminder>): DueReminder => ({
    status: 'due_soon',
    reminder: {
      id: 'r1', carId: car().id, ownerId: 'u1', title: 'Oil change', category: 'oil_change',
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...over,
    },
  });
  const push = (lang: 'en' | 'uk' | 'ru', ...rs: Partial<Reminder>[]) => remindersPush(rs.map(due), car(), lang, '2026-08-05');

  it('one reminder is the title, with a link to the reminders tab', () => {
    expect(push('en', { dueMileage: 50500 }))
      .toEqual({ title: '🔧 Oil change', body: 'In 500 km', url: `/cars/${car().id}?tab=reminders` });
  });

  it('says how late it is, by mileage and by date', () => {
    expect(push('uk', { dueMileage: 49500 }).body).toBe('Прострочено на 500 км');
    expect(push('uk', { dueDate: '2026-08-01' }).body).toBe('Прострочено на 4 дн.');
  });

  it('due today is "today", not "0 days overdue"', () => {
    expect(push('ru', { dueDate: '2026-08-05' }).body).toBe('Сегодня');
  });

  it('shows both targets, so an overdue date is not hidden by a far mileage', () => {
    expect(push('en', { dueDate: '2026-08-01', dueMileage: 55000 }).body).toBe('4 days overdue · In 5000 km');
  });

  it('several reminders come as one push titled with the car', () => {
    expect(push('en', { dueDate: '2026-08-01' }, { title: 'Insurance', dueDate: '2026-08-10' }))
      .toMatchObject({ title: '🔧 VW Golf', body: 'Oil change: 4 days overdue\nInsurance: In 5 days' });
  });

  it('a long list is cut', () => {
    expect(push('en', ...Array.from({ length: 7 }, () => ({ dueDate: '2026-08-10' }))).body.split('\n')).toHaveLength(6);
  });
});
