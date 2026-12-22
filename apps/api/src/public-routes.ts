import type { Car, Event } from '@carlog/contracts';
import type { CarRepository, EventRepository } from '@carlog/domain';
import { ok, type ApiResult } from './errors';
import type { ApiEvent } from './router';
import { toPublicCar } from './to-public-car';

export type PublicDeps = {
  cars: CarRepository; events: EventRepository;
};

// Handles /public/cars/{carId} — unauthenticated. Returns undefined for non-matching paths.
export async function handlePublicRoute(deps: PublicDeps, event: ApiEvent): Promise<ApiResult | undefined> {
  const { method, path, pathParams } = event;
  if (!path.startsWith('/public/cars/')) return undefined;
  const carId = pathParams.carId;
  if (method !== 'GET' || !carId) return ok(404, { error: 'Not found' });

  const shared = await loadSharedCar(deps, carId);
  return shared ? ok(200, toPublicCar(shared.car, shared.events)) : ok(404, { error: 'Not found' });
}

/** The car and its history while the owner shares it, else null. */
export async function loadSharedCar(
  deps: PublicDeps, carId: string,
): Promise<{ car: Car; events: Event[] } | null> {
  const ownerId = await deps.cars.findSharedOwnerId(carId);
  if (!ownerId) return null;
  const car = await deps.cars.getById(ownerId, carId);
  if (!car?.shared) return null;
  return { car, events: await deps.events.listByCar(ownerId, carId) };
}
