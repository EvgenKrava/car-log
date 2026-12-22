import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Car, Event } from '@carlog/contracts';
import { InMemoryCarRepository } from './in-memory-car-repository';
import { InMemoryEventRepository } from './in-memory-event-repository';
import type { ApiEvent } from './router';
import { handleSharePageRoute, type SharePageDeps } from './share-page-route';

const SHELL = '<html><head><title>CarLog</title></head><body><div id="root"></div></body></html>';
const car: Car = {
  id: 'c1', ownerId: 'owner-secret', make: 'Toyota', model: 'Corolla', year: 2020, mileage: 45000,
  fuelType: 'petrol', vin: 'JTDBR32E720012345', licensePlate: 'AA1234BB', nickname: 'Baby', shared: false,
  createdAt: 'x', updatedAt: 'x', mileageUpdatedAt: 'x',
};
const record = (id: string, date: string): Event => ({
  id, carId: 'c1', ownerId: 'owner-secret', date, mileage: 1, cost: 777, currency: 'UAH',
  category: 'oil_change', works: [], createdAt: 'x', updatedAt: 'x',
});
const request = (over: Partial<ApiEvent> = {}): ApiEvent => ({
  method: 'GET', path: '/s/c1', ownerId: null, username: null, groups: [],
  pathParams: { carId: 'c1' }, queryParams: {}, body: null, ...over,
});

let deps: SharePageDeps & { cars: InMemoryCarRepository; events: InMemoryEventRepository };
beforeEach(async () => {
  deps = {
    cars: new InMemoryCarRepository(), events: new InMemoryEventRepository(),
    loadAppShell: async () => SHELL, webOrigin: 'https://carlog.example',
  };
  await deps.cars.create(car);
  await deps.events.create(record('e1', '2024-01-01'));
  await deps.events.create(record('e2', '2026-01-01'));
});

describe('handleSharePageRoute', () => {
  it('adds preview tags in the owner\'s language and nothing private', async () => {
    await deps.cars.setShared('owner-secret', 'c1', true, { vin: false, licensePlate: false, costs: false, notes: false, lang: 'ru' });
    const res = await handleSharePageRoute(deps, request());
    expect(res?.statusCode).toBe(200);
    expect(res?.headers['Content-Type']).toContain('text/html');
    expect(res?.body).toContain('<meta property="og:title" content="Toyota Corolla, 2020: история обслуживания" />');
    expect(res?.body).toMatch(/og:description" content="45\s000 км · 2 записи · 2024–2026"/);
    expect(res?.body).toContain('https://carlog.example/og/car-history-ru.png');
    expect(res?.body).toContain('<div id="root">');
    expect(res?.body.match(/<title>/g)).toHaveLength(1);
    for (const secret of ['owner-secret', 'JTDBR32E720012345', 'AA1234BB', 'Baby', '777']) expect(res?.body).not.toContain(secret);
  });

  it('defaults to Ukrainian for links shared before the settings existed', async () => {
    await deps.cars.setShared('owner-secret', 'c1', true);
    expect((await handleSharePageRoute(deps, request()))?.body).toContain('історія обслуговування');
  });

  it('escapes user text and keeps "$" patterns literal', async () => {
    await deps.cars.create({ ...car, make: '"><script>x</script>', model: '$& $1' });
    await deps.cars.setShared('owner-secret', 'c1', true);
    const body = (await handleSharePageRoute(deps, request()))?.body ?? '';
    expect(body).not.toContain('<script>');
    expect(body).toContain('$&amp; $1');
  });

  it('serves the plain shell with 404 when the car is not shared', async () => {
    expect(await handleSharePageRoute(deps, request())).toMatchObject({ statusCode: 404, body: SHELL });
  });

  it('still opens the page when the lookup fails, and says 503 without a shell', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = { ...deps, cars: Object.assign(new InMemoryCarRepository(), { findSharedOwnerId: async () => { throw new Error('boom'); } }) };
    expect(await handleSharePageRoute(broken, request())).toMatchObject({ statusCode: 200, body: SHELL });
    expect((await handleSharePageRoute({ ...deps, loadAppShell: async () => null }, request()))?.statusCode).toBe(503);
  });
});
