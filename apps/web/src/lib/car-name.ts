import type { Car } from '@carlog/contracts';

// What the owner calls the car: the nickname, or make and model when there is none.
export const carName = (car: Pick<Car, 'nickname' | 'make' | 'model'>): string => car.nickname || `${car.make} ${car.model}`;
