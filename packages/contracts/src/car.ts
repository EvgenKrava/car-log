import { z } from 'zod';

export const FuelTypeSchema = z.enum(['petrol', 'diesel', 'electric', 'hybrid', 'lpg', 'other']);

// Treat an empty string as "not provided": match '' first (→ undefined),
// otherwise validate with the given string schema. Output type is `string | undefined`.
const emptyToUndefined = (s: z.ZodString) =>
  z
    .literal('')
    .transform(() => undefined)
    .or(s.optional());

export const CreateCarSchema = z.object({
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(60),
  year: z.number().int().min(1900).max(2027),
  mileage: z.number().int().min(0),
  fuelType: FuelTypeSchema,
  // Displacement in liters (e.g. 1.6, 2.0). 20L ceiling covers trucks; EVs leave it unset.
  engineVolume: z.number().positive().max(20).optional(),
  nickname: emptyToUndefined(z.string().max(60)),
  vin: emptyToUndefined(z.string().regex(/^[A-HJ-NPR-Z0-9]{11,17}$/i, 'invalid VIN')),
  licensePlate: emptyToUndefined(z.string().max(15)),
});

// What a shared car page reveals beyond the make, mileage and list of works. Everything is
// off until the owner turns it on: the page is open to anyone who has the link.
export const ShareSettingsSchema = z.object({
  vin: z.boolean().default(false),
  licensePlate: z.boolean().default(false),
  costs: z.boolean().default(false),
  notes: z.boolean().default(false),
  // The owner's language when they shared: a messenger's link preview has no reader language.
  lang: z.enum(['en', 'uk', 'ru']).default('uk'),
});

export const CarSchema = CreateCarSchema.extend({
  id: z.string().uuid(),
  ownerId: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  // When the odometer value last actually changed — server-owned, distinct from
  // `updatedAt` which moves on ANY edit (e.g. a nickname change). This is the honest
  // "how stale is the mileage" signal notifications key off of.
  mileageUpdatedAt: z.string().datetime(),
  shared: z.boolean().default(false),
  shareSettings: ShareSettingsSchema.optional(),
});

export type FuelType = z.infer<typeof FuelTypeSchema>;
export type ShareSettings = z.infer<typeof ShareSettingsSchema>;
export type Car = z.infer<typeof CarSchema>;
export type CreateCarInput = z.infer<typeof CreateCarSchema>;
