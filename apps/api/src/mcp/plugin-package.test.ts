import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CarExportSchema } from '@carlog/contracts';
import { sumSpend } from '@carlog/domain';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../../../chatgpt-plugin/${name}`, import.meta.url), 'utf-8'));
const openai = read('plugin.json').extensions['com.openai'];

// OpenAI rejects the upload when these are off, and its reviewers run the cases as written.
describe('ChatGPT plugin package', () => {
  it('keeps the listing within OpenAI limits', () => {
    const { displayName, shortDescription, longDescription, defaultPrompt } = openai.interface;
    expect(displayName.length).toBeLessThanOrEqual(30);
    expect(shortDescription.length).toBeLessThanOrEqual(30);
    expect(longDescription.length).toBeLessThanOrEqual(4000);
    expect(defaultPrompt).toHaveLength(3);
    expect(openai.review.test_cases.positive).toHaveLength(5);
    expect(openai.review.test_cases.negative).toHaveLength(3);
  });

  it('has a demo car that imports and matches the expected answers', () => {
    const demo = CarExportSchema.parse(read('demo-car.json'));
    const events = demo.events.map((e, i) => ({ ...e, id: String(i), carId: 'c', ownerId: 'o', createdAt: '', updatedAt: '' }));
    expect(sumSpend(events, { from: '2026-01-01', to: '2026-12-31' }).totals).toEqual([{ currency: 'UAH', total: 20950 }]);
    expect(openai.review.test_cases.positive[1].expected_behavior).toContain('20,950 UAH');
  });
});
