import {
  DeleteCommand, GetCommand, PutCommand, ScanCommand, UpdateCommand, type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import type { EmailedMap } from '@carlog/domain';

// One row per owner who turned reminder emails on. It holds the Cognito username, not the
// address: the worker looks the verified email up at send time, so an address is never
// stored here and a changed or deleted account takes effect at once.
export type EmailSubscriptionRecord = {
  ownerId: string;
  username: string;
  lang: 'uk' | 'ru' | 'en';
  emailed: EmailedMap;
  updatedAt: string;
};

export interface EmailSubscriptionRepository {
  get(ownerId: string): Promise<EmailSubscriptionRecord | null>;
  /** Keeps the existing `emailed` map, so re-subscribing or a new language repeats nothing. */
  upsert(rec: Omit<EmailSubscriptionRecord, 'emailed'>): Promise<void>;
  listAll(): Promise<EmailSubscriptionRecord[]>;
  delete(ownerId: string): Promise<void>;
  /** No-op when the row is gone (turned off while the worker was running). */
  saveEmailed(ownerId: string, emailed: EmailedMap): Promise<void>;
}

const KIND = 'email-subscription';
const key = (ownerId: string) => ({ PK: `USER#${ownerId}`, SK: 'EMAIL#reminders' });
const toRecord = (row: Record<string, unknown>): EmailSubscriptionRecord => {
  const { ownerId, username, lang, emailed, updatedAt } = row as EmailSubscriptionRecord;
  return { ownerId, username, lang, emailed, updatedAt };
};

// No TTL, unlike push rows: the person who has not opened the app for months is exactly
// the one the letter is for. Deleting the CarLog account removes the row (same partition).
export class DynamoEmailSubscriptionRepository implements EmailSubscriptionRepository {
  constructor(private readonly tableName: string, private readonly client: DynamoDBDocumentClient) {}

  async get(ownerId: string): Promise<EmailSubscriptionRecord | null> {
    const res = await this.client.send(new GetCommand({ TableName: this.tableName, Key: key(ownerId) }));
    return res.Item ? toRecord(res.Item) : null;
  }

  async upsert(rec: Omit<EmailSubscriptionRecord, 'emailed'>): Promise<void> {
    const emailed = (await this.get(rec.ownerId))?.emailed ?? {};
    await this.client.send(new PutCommand({
      TableName: this.tableName, Item: { ...rec, emailed, kind: KIND, ...key(rec.ownerId) },
    }));
  }

  // Once a day over a small table; every page is read so no subscriber is skipped.
  async listAll(): Promise<EmailSubscriptionRecord[]> {
    const rows: EmailSubscriptionRecord[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const res = await this.client.send(new ScanCommand({
        TableName: this.tableName, ExclusiveStartKey,
        FilterExpression: '#k = :kind', ExpressionAttributeNames: { '#k': 'kind' }, ExpressionAttributeValues: { ':kind': KIND },
      }));
      rows.push(...(res.Items ?? []).map(toRecord));
      ExclusiveStartKey = res.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return rows;
  }

  async delete(ownerId: string): Promise<void> {
    await this.client.send(new DeleteCommand({ TableName: this.tableName, Key: key(ownerId) }));
  }

  async saveEmailed(ownerId: string, emailed: EmailedMap): Promise<void> {
    try {
      await this.client.send(new UpdateCommand({
        TableName: this.tableName, Key: key(ownerId), UpdateExpression: 'SET emailed = :e',
        ConditionExpression: 'attribute_exists(PK)', ExpressionAttributeValues: { ':e': emailed },
      }));
    } catch (err) {
      if (!(err instanceof ConditionalCheckFailedException)) throw err;
    }
  }
}
