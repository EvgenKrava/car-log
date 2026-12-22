import { describe, expect, it } from 'vitest';
import type { Car, Reminder } from '@carlog/contracts';
import { dueReminders } from '@carlog/domain';
import { reminderEmail } from './reminder-email-copy';

const car = { id: 'c1', make: 'VW', model: 'Golf', nickname: 'Rex & <b>Co</b>', mileage: 50000, mileageUpdatedAt: '2026-07-01T00:00:00.000Z' } as Car;
const r = (over: Partial<Reminder>): Reminder => ({
  id: 'r1', carId: 'c1', ownerId: 'a', title: 'Oil <script>', category: 'oil_change', createdAt: '', updatedAt: '', ...over,
});
const letter = (lang: 'uk' | 'ru' | 'en', ...rs: Reminder[]) =>
  reminderEmail([{ car, due: dueReminders(rs, car.mileage, '2026-08-08') }], lang, '2026-08-08', 'https://carlog.example');

describe('reminderEmail', () => {
  it('escapes what the user typed', () => {
    const { html } = letter('en', r({ dueDate: '2026-08-08' }));
    expect(html).toContain('Oil &lt;script&gt;');
    expect(html).toContain('Rex &amp; &lt;b&gt;Co&lt;/b&gt;');
  });

  it('shows both targets, says "today" on the day, and links to the car and to the off switch', () => {
    const { text, unsubscribeUrl } = letter('uk', r({ dueDate: '2026-08-08', dueMileage: 50500 }));
    expect(text).toContain('Сьогодні · За 500 км');
    expect(text).toContain('https://carlog.example/cars/c1?tab=reminders');
    expect(text).toContain('Пробіг не оновлювався 38 дн.');
    expect(unsubscribeUrl).toBe('https://carlog.example/profile#email-reminders');
    expect(text).toContain(unsubscribeUrl);
  });
});
