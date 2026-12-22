import { describe, expect, it } from 'vitest';
import type { CandidateEvent, Car, CreateEventInput, Event } from '@carlog/contracts';
import { findSameCar, findSimilarRecord, missingRecords } from './duplicates';

const at = '2026-01-01T00:00:00.000Z';
const car = (over: Partial<Car>): Car => ({
  id: 'a', ownerId: 'o', make: 'Toyota', model: 'Corolla', year: 2020, mileage: 1000, fuelType: 'petrol',
  createdAt: at, updatedAt: at, mileageUpdatedAt: at, shared: false, ...over,
});
const record = (over: Partial<CreateEventInput> = {}): CreateEventInput => ({
  date: '2024-03-12', mileage: 45000, cost: 1200, currency: 'UAH', category: 'oil_change', works: [], ...over,
});
const saved = (over: Partial<CreateEventInput> = {}): Event => ({
  ...record(over), id: 'e', carId: 'a', ownerId: 'o', createdAt: at, updatedAt: at,
} as Event);

describe('findSameCar', () => {
  const file = { make: 'toyota ', model: 'COROLLA', year: 2020 };

  it('is certain about the same VIN or plate, whatever the case, spaces or alphabet', () => {
    expect(findSameCar({ ...file, model: 'E210', vin: 'jtdbr32e720012345' }, [car({ vin: 'JTDBR32E720012345' })])?.certain).toBe(true);
    expect(findSameCar({ ...file, licensePlate: 'АА 1234 ВВ' }, [car({ licensePlate: 'AA1234BB' })])?.certain).toBe(true);
  });
  it('only suspects a car of the same make, model and year', () => {
    expect(findSameCar(file, [car({ vin: 'JTDBR32E720012345' })])).toMatchObject({ car: { id: 'a' }, certain: false });
    expect(findSameCar(file, [car({ year: 2019 })])).toBeNull();
  });
  it('tells two cars of one model apart by VIN or plate', () => {
    expect(findSameCar({ ...file, vin: 'JTDBR32E720012345' }, [car({ vin: 'JTDBR32E720099999' })])).toBeNull();
    expect(findSameCar({ ...file, licensePlate: 'AA1234BB' }, [car({ licensePlate: 'AA9999BB' })])).toBeNull();
  });
  it('prefers the surest match', () => {
    const garage = [car({ id: 'similar' }), car({ id: 'plate', licensePlate: 'AA1234BB' })];
    expect(findSameCar({ ...file, licensePlate: 'AA1234BB' }, garage)).toMatchObject({ car: { id: 'plate' }, certain: true });
  });
});

describe('missingRecords', () => {
  it('leaves out exact copies only', () => {
    const other = record({ works: [{ description: 'Brake pads', parts: [] }] });
    expect(missingRecords([record(), other], [saved()])).toEqual([other]);
    expect(missingRecords([record()], [])).toHaveLength(1);
  });
});

describe('findSimilarRecord', () => {
  const draft = (over: Partial<CandidateEvent> = {}): CandidateEvent => ({ ...record(), ...over } as CandidateEvent);

  it('matches the same day and category when the draft lacks numbers', () => {
    expect(findSimilarRecord(draft({ mileage: undefined, cost: 0, title: 'Олива' }), [saved()])).toBeDefined();
  });
  it('matches another category when the mileage and price are the same', () => {
    expect(findSimilarRecord(draft({ category: 'repair' }), [saved()])).toBeDefined();
    expect(findSimilarRecord(draft({ category: 'repair', cost: 0 }), [saved()])).toBeUndefined();
  });
  it('does not match another day, mileage or price, or a draft without a date', () => {
    for (const over of [{ date: '2024-03-13' }, { mileage: 46000 }, { cost: 900 }, { date: '' }]) {
      expect(findSimilarRecord(draft(over), [saved()])).toBeUndefined();
    }
  });
});
