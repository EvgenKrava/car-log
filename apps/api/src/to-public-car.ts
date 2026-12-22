import { ShareSettingsSchema, type Car, type Event, type PublicCar } from '@carlog/contracts';
import { summarizeHistory } from '@carlog/domain';

// The only place that decides what a stranger with the link can read. Fields are listed one
// by one (never spread), so a new Car or Event field stays private until it is added here.
// Never public: the owner, the nickname, reminders, receipts and shop links.
export function toPublicCar(car: Car, events: Event[]): PublicCar {
  const show = ShareSettingsSchema.parse(car.shareSettings ?? {});
  return {
    id: car.id,
    make: car.make,
    model: car.model,
    year: car.year,
    fuelType: car.fuelType,
    engineVolume: car.engineVolume,
    mileage: car.mileage,
    vin: show.vin ? car.vin : undefined,
    licensePlate: show.licensePlate ? car.licensePlate : undefined,
    summary: summarizeHistory(events, { includeCosts: show.costs }),
    events: events.map((e) => ({
      id: e.id,
      date: e.date,
      category: e.category,
      mileage: e.mileage,
      cost: show.costs ? e.cost : 0, // 0 means "not recorded" everywhere in the app
      currency: e.currency,
      title: e.title,
      notes: show.notes ? e.notes : undefined,
      works: e.works.map((w) => ({
        description: w.description,
        parts: w.parts.map((p) => ({
          name: p.name,
          brand: p.brand,
          partNumber: p.partNumber,
          quantity: p.quantity,
          notes: show.notes ? p.notes : undefined,
        })),
      })),
    })),
  };
}
