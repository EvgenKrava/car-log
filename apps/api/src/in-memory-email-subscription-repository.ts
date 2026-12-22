import type { EmailedMap } from '@carlog/domain';
import type { EmailSubscriptionRecord, EmailSubscriptionRepository } from './email-subscription-repository';

export class InMemoryEmailSubscriptionRepository implements EmailSubscriptionRepository {
  private rows = new Map<string, EmailSubscriptionRecord>();

  async get(ownerId: string): Promise<EmailSubscriptionRecord | null> {
    return structuredClone(this.rows.get(ownerId) ?? null);
  }

  async upsert(rec: Omit<EmailSubscriptionRecord, 'emailed'>): Promise<void> {
    this.rows.set(rec.ownerId, { ...rec, emailed: this.rows.get(rec.ownerId)?.emailed ?? {} });
  }

  async listAll(): Promise<EmailSubscriptionRecord[]> {
    return structuredClone([...this.rows.values()]);
  }

  async delete(ownerId: string): Promise<void> {
    this.rows.delete(ownerId);
  }

  async saveEmailed(ownerId: string, emailed: EmailedMap): Promise<void> {
    const row = this.rows.get(ownerId);
    if (row) this.rows.set(ownerId, { ...row, emailed });
  }
}
