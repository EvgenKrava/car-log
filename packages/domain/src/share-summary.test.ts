import { describe, expect, it } from 'vitest';
import type { Event } from '@carlog/contracts';
import { summarizeHistory } from './share-summary';

const event = (over: Partial<Event>): Event => ({
  id: 'e', carId: 'c', ownerId: 'u', date: '2025-01-01', mileage: 1000, cost: 100, currency: 'UAH',
  category: 'oil_change', works: [], createdAt: 'x', updatedAt: 'x', ...over,
});

describe('summarizeHistory', () => {
  const events = [
    event({ date: '2024-03-01', mileage: 40000 }),
    event({ date: '2026-07-01', mileage: 60000, cost: 50, currency: 'USD' }),
    event({ date: '2025-05-01', mileage: 50000, category: 'brakes', cost: 0 }),
    event({ date: '2026-08-01', mileage: 61000, category: 'other', cost: 25 }),
  ];

  it('gives the period, the count and the newest record per category', () => {
    expect(summarizeHistory(events, { includeCosts: false })).toEqual({
      recordCount: 4, firstDate: '2024-03-01', lastDate: '2026-08-01',
      latest: [
        { category: 'oil_change', date: '2026-07-01', mileage: 60000 },
        { category: 'brakes', date: '2025-05-01', mileage: 50000 },
      ],
      spend: [],
    });
  });

  it('sums spend per currency only when costs are included', () => {
    expect(summarizeHistory(events, { includeCosts: true }).spend).toEqual([
      { currency: 'UAH', total: 125 }, { currency: 'USD', total: 50 },
    ]);
  });

  it('handles an empty history', () => {
    expect(summarizeHistory([], { includeCosts: true })).toEqual({
      recordCount: 0, firstDate: undefined, lastDate: undefined, latest: [], spend: [],
    });
  });
});
