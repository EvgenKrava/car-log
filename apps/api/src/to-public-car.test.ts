import { describe, it, expect } from 'vitest';
import { toPublicCar } from './to-public-car';

describe('toPublicCar', () => {
  it('maps allowed fields and drops owner data', () => {
    const car = {
      id: 'c1',
      ownerId: 'secret',
      make: 'M',
      model: 'G',
      year: 2008,
      fuelType: 'petrol',
      mileage: 100,
      vin: 'V',
      licensePlate: 'P',
      shared: true,
      createdAt: 'x',
      updatedAt: 'y',
    } as never;
    const events = [
      {
        id: 'e1',
        ownerId: 'secret',
        carId: 'c1',
        date: '2026-01-01',
        category: 'oil_change',
        mileage: 100,
        cost: 50,
        currency: 'UAH',
        works: [],
        createdAt: 'x',
        updatedAt: 'y',
      },
    ] as never;
    const pc = toPublicCar(car, events);
    expect(JSON.stringify(pc)).not.toContain('secret');
    expect(JSON.stringify(pc)).not.toContain('ownerId');
    expect(JSON.stringify(pc)).not.toContain('createdAt');
    expect(JSON.stringify(pc)).not.toContain('updatedAt');
    expect(pc).toMatchObject({
      make: 'M',
      events: [{ id: 'e1' }],
    });
  });

  const works = [{ description: 'Oil', parts: [{ name: 'Filter', quantity: 1, notes: 'PRIVATE', purchaseLink: 'https://shop.example/x' }] }];
  const full = { id: 'c1', ownerId: 'u', make: 'M', model: 'G', year: 2008, fuelType: 'petrol', mileage: 100, vin: 'VIN1', licensePlate: 'PLATE1', nickname: 'NICK', shared: true };
  const history = [{ id: 'e1', date: '2026-01-01', category: 'oil_change', mileage: 100, cost: 50, currency: 'UAH', notes: 'PRIVATE', works }];

  it('hides VIN, plate, costs and notes until the owner shows them', () => {
    const pc = toPublicCar(full as never, history as never);
    const json = JSON.stringify(pc);
    for (const hidden of ['VIN1', 'PLATE1', 'NICK', 'PRIVATE', 'shop.example']) expect(json).not.toContain(hidden);
    expect(pc.events[0]?.cost).toBe(0);
    expect(pc.summary.spend).toEqual([]);
  });

  it('shows what the owner turned on, but never the nickname or shop links', () => {
    const shareSettings = { vin: true, licensePlate: true, costs: true, notes: true, lang: 'uk' };
    const pc = toPublicCar({ ...full, shareSettings } as never, history as never);
    expect(pc).toMatchObject({
      vin: 'VIN1', licensePlate: 'PLATE1', summary: { spend: [{ currency: 'UAH', total: 50 }] },
      events: [{ cost: 50, notes: 'PRIVATE', works: [{ parts: [{ notes: 'PRIVATE' }] }] }],
    });
    expect(JSON.stringify(pc)).not.toContain('NICK');
    expect(JSON.stringify(pc)).not.toContain('shop.example');
  });
});