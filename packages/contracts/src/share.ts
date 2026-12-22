import { z } from 'zod';
import { WorkSchema, EventCategorySchema } from './event';
import { FuelTypeSchema, ShareSettingsSchema } from './car';

export const SetSharingSchema = z.object({
  shared: z.boolean(),
  // Omitted: the stored settings stay as they are.
  settings: ShareSettingsSchema.optional(),
});

export const PublicEventSchema = z.object({
  id: z.string(), date: z.string(), category: EventCategorySchema,
  mileage: z.number(), cost: z.number(), currency: z.string(),
  title: z.string().optional(), notes: z.string().optional(),
  works: z.array(WorkSchema),
});
// Totals shown at the top of the page, in the PDF and in the link preview.
export const PublicSummarySchema = z.object({
  recordCount: z.number(),
  firstDate: z.string().optional(), lastDate: z.string().optional(),
  // The newest record of each category that has one, newest first.
  latest: z.array(z.object({ category: EventCategorySchema, date: z.string(), mileage: z.number() })),
  // Per currency; empty when the owner hides costs.
  spend: z.array(z.object({ currency: z.string(), total: z.number() })),
});
export const PublicCarSchema = z.object({
  id: z.string(), make: z.string(), model: z.string(), year: z.number(),
  fuelType: FuelTypeSchema, engineVolume: z.number().optional(),
  mileage: z.number(), vin: z.string().optional(), licensePlate: z.string().optional(),
  summary: PublicSummarySchema,
  events: z.array(PublicEventSchema),
});

export type SetSharingInput = z.infer<typeof SetSharingSchema>;
export type PublicEvent = z.infer<typeof PublicEventSchema>;
export type PublicSummary = z.infer<typeof PublicSummarySchema>;
export type PublicCar = z.infer<typeof PublicCarSchema>;