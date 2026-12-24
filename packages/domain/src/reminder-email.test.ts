import { describe, expect, it } from 'vitest';
import type { Reminder } from '@carlog/contracts';
import { dueReminders } from './reminder';
import { decideReminderEmail } from './reminder-email';

const reminder = (over: Partial<Reminder> = {}): Reminder => ({
  id: 'r1', carId: 'c1', ownerId: 'o1', title: 'Oil', category: 'oil_change',
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...over,
});
const at = (today: string, ...rs: Reminder[]) => dueReminders(rs, 50_000, today);

describe('dueReminders', () => {
  it('drops far-off reminders and puts overdue ones first', () => {
    const due = at('2026-08-08',
      reminder({ id: 'soon', dueDate: '2026-08-20' }),
      reminder({ id: 'late', dueMileage: 49_000 }),
      reminder({ id: 'far', dueDate: '2027-08-20' }));
    expect(due.map((d) => [d.reminder.id, d.status])).toEqual([['late', 'overdue'], ['soon', 'due_soon']]);
  });
});

describe('decideReminderEmail', () => {
  const r = reminder({ dueDate: '2026-08-20' });

  it('sends once when due soon, once when overdue, then monthly', () => {
    let emailed = {};
    const sentOn: string[] = [];
    for (let t = Date.parse('2026-07-01'); t <= Date.parse('2026-10-25'); t += 86_400_000) {
      const today = new Date(t).toISOString().slice(0, 10);
      const res = decideReminderEmail(at(today, r), emailed, today);
      if (res.send) sentOn.push(today);
      emailed = res.nextEmailed;
    }
    expect(sentOn).toEqual(['2026-07-21', '2026-08-20', '2026-09-19', '2026-10-19']);
  });

  it('a second reminder coming due triggers a letter even if the first was just listed', () => {
    const first = decideReminderEmail(at('2026-08-08', r), {}, '2026-08-08');
    const both = at('2026-08-09', r, reminder({ id: 'r2', dueDate: '2026-09-01' }));
    const res = decideReminderEmail(both, first.nextEmailed, '2026-08-09');
    expect(res.send).toBe(true);
    expect(res.nextEmailed).toEqual({ 'c1#r1': 'due_soon@2026-08-09', 'c1#r2': 'due_soon@2026-08-09' });
  });

  it('forgets a completed reminder, so its next occurrence is announced again', () => {
    expect(decideReminderEmail([], { 'c1#r1': 'overdue@2026-08-01' }, '2026-08-08')).toEqual({ send: false, nextEmailed: {} });
  });
});
