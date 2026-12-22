import { z } from 'zod';

const LangSchema = z.enum(['uk', 'ru', 'en']);

// Turning reminder emails on. The address is never sent by the client: the API uses the
// verified email of the signed-in account, so nobody can subscribe someone else.
export const EmailSubscriptionSchema = z.object({ lang: LangSchema });

export const EmailSubscriptionStatusSchema = z.object({
  /** False while emails are off on the server or the account has no verified email. */
  available: z.boolean(),
  enabled: z.boolean(),
  /** Where letters go; present when available. */
  email: z.string().optional(),
  /** Language of the letters; present when enabled. */
  lang: LangSchema.optional(),
});

export type EmailSubscription = z.infer<typeof EmailSubscriptionSchema>;
export type EmailSubscriptionStatus = z.infer<typeof EmailSubscriptionStatusSchema>;
