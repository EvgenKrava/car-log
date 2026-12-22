export class ForbiddenError extends Error {}

export type AdminActor = { sub: string; isAdmin: boolean };

export function requireAdmin(actor: AdminActor): void {
  if (!actor.isAdmin) throw new ForbiddenError('Admin role required');
}
