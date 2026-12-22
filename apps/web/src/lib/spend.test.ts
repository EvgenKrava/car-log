import { describe, expect, it } from 'vitest';
import { singleCurrencyTotal, spendByYear } from './spend';

const ev = (date: string, cost: number, currency = 'UAH') => ({ date, cost, currency });

describe('spendByYear', () => {
  it('returns null when nothing has a cost', () => {
    expect(spendByYear([], '2026-12-22')).toBeNull();
    expect(spendByYear([ev('2026-01-01', 0)], '2026-12-22')).toBeNull();
  });

  it('sums per year and keeps empty years up to the current one', () => {
    expect(spendByYear([ev('2024-03-01', 100), ev('2024-05-01', 50)], '2026-12-22')).toEqual({
      currency: 'UAH', total: 150, mixed: false,
      years: [{ year: '2024', value: 150 }, { year: '2025', value: 0 }, { year: '2026', value: 0 }],
    });
  });

  it('uses the main currency and flags the mix', () => {
    const s = spendByYear([ev('2026-01-01', 900), ev('2026-02-01', 40, 'EUR')], '2026-12-22');
    expect(s).toMatchObject({ currency: 'UAH', total: 900, mixed: true });
  });

  it('shows at most the last five years but keeps the full total', () => {
    const s = spendByYear([ev('2015-01-01', 10), ev('2026-01-01', 20)], '2026-12-22');
    expect(s?.years.map((y) => y.year)).toEqual(['2022', '2023', '2024', '2025', '2026']);
    expect(s?.total).toBe(30);
  });
});

describe('singleCurrencyTotal', () => {
  it('sums one currency and refuses a mix', () => {
    expect(singleCurrencyTotal([ev('2026-01-01', 1), ev('2026-01-02', 2)])).toEqual({ value: 3, currency: 'UAH' });
    expect(singleCurrencyTotal([ev('2026-01-01', 1), ev('2026-01-02', 2, 'EUR')])).toBeNull();
    expect(singleCurrencyTotal([ev('2026-01-01', 0)])).toBeNull();
  });
});
