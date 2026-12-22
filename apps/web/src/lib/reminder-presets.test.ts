import { describe, expect, it } from 'vitest';
import { CreateReminderSchema } from '@carlog/contracts';
import {
  REMINDER_PRESET_KEYS, addMonthsISO, availablePresets, buildReminderPreset, nextSeasonalISO,
} from './reminder-presets';

describe('addMonthsISO', () => {
  it('adds whole months', () => {
    expect(addMonthsISO('2026-12-22', 12)).toBe('2027-12-22');
    expect(addMonthsISO('2026-11-05', 3)).toBe('2027-02-05');
  });
  it('clamps to the end of a shorter month', () => {
    expect(addMonthsISO('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsISO('2024-02-29', 12)).toBe('2025-02-28');
  });
});

describe('nextSeasonalISO', () => {
  const dates = ['04-15', '10-15'];
  it('picks the first date strictly after today', () => {
    expect(nextSeasonalISO('2026-12-22', dates)).toBe('2027-04-15');
    expect(nextSeasonalISO('2027-04-14', dates)).toBe('2027-04-15');
    expect(nextSeasonalISO('2027-04-15', dates)).toBe('2027-10-15');
    expect(nextSeasonalISO('2027-10-15', dates)).toBe('2028-04-15');
  });
});

describe('buildReminderPreset', () => {
  it('fills the oil change by mileage and date, repeating', () => {
    expect(buildReminderPreset('oil', 'Oil change', 87_400, '2026-12-22')).toEqual({
      title: 'Oil change', category: 'oil_change',
      dueDate: '2027-12-22', dueMileage: 97_400, repeatMonths: 12, repeatKm: 10_000,
    });
  });
  it('leaves the insurance date for the person to enter', () => {
    const preset = buildReminderPreset('insurance', 'Insurance', 50_000, '2026-12-22');
    expect(preset.dueDate).toBeUndefined();
    expect(preset.dueMileage).toBeUndefined();
    expect(preset.repeatMonths).toBe(12);
  });
  it('puts the tyre swap on the next seasonal date', () => {
    expect(buildReminderPreset('tires', 'Tyres', 0, '2026-12-22')).toMatchObject({
      category: 'tires', dueDate: '2027-04-15', repeatMonths: 6,
    });
  });
  it('produces input the API accepts once a date is present', () => {
    for (const key of REMINDER_PRESET_KEYS) {
      const preset = buildReminderPreset(key, 'Title', 120_000, '2026-12-22');
      const result = CreateReminderSchema.safeParse({ dueDate: '2027-06-01', ...preset });
      expect(result.success, key).toBe(true);
    }
  });
});

describe('availablePresets', () => {
  const titlesOf = (key: string) => [`en ${key}`, `uk ${key}`];
  it('offers every preset for a car without reminders', () => {
    expect(availablePresets([], titlesOf)).toEqual([...REMINDER_PRESET_KEYS]);
  });
  it('hides a preset the car already has, in any language and letter case', () => {
    const left = availablePresets([{ title: ' UK Oil ' }, { title: 'en tires' }], titlesOf);
    expect(left).toEqual(['insurance', 'inspection', 'brakeFluid']);
  });
});
