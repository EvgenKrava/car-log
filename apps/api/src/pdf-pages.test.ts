import { inflateSync } from 'node:zlib';
import { describe, it, expect } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { pdfOf } from './pdf-fixture';
import { MAX_PDF_PAGES, pdfsAsImages, renderPdf } from './pdf-pages';

const documentBlock = (pdf: Buffer): Anthropic.DocumentBlockParam => ({
  type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') },
});

describe('renderPdf', () => {
  it('draws a page as a grayscale PNG with its content in place', async () => {
    const { pages, pageCount } = await renderPdf(pdfOf(1));
    expect(pageCount).toBe(1);
    const png = pages[0]!;
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    expect(Math.abs(height - 2000)).toBeLessThanOrEqual(1);
    const rows = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
    const pixel = (x: number, y: number) => rows[y * (width + 1) + 1 + x];
    expect(rows).toHaveLength((width + 1) * height);
    expect(pixel(100, 100)).toBe(0);
    expect(pixel(width - 100, 100)).toBe(255);
    expect(pixel(100, height - 100)).toBe(255);
  });

  it('fails on a file that is not a PDF', async () => {
    await expect(renderPdf(Buffer.from('nope'))).rejects.toThrow();
  });
});

describe('pdfsAsImages', () => {
  it('replaces only the PDF blocks and keeps their place', async () => {
    const text = { type: 'text' as const, text: 'read it' };
    const { messages } = await pdfsAsImages({
      messages: [{ role: 'user', content: 'hi' }, { role: 'user', content: [documentBlock(pdfOf(2)), text] }],
    });
    expect(messages[0]).toEqual({ role: 'user', content: 'hi' });
    const content = messages[1]!.content as Anthropic.ContentBlockParam[];
    expect(content.map((b) => b.type)).toEqual(['image', 'image', 'text']);
  });

  it('shows the first pages of a long PDF and tells the model about the rest', async () => {
    const { messages } = await pdfsAsImages({
      messages: [{ role: 'user', content: [documentBlock(pdfOf(MAX_PDF_PAGES + 1))] }],
    });
    const content = messages[0]!.content as Anthropic.ContentBlockParam[];
    expect(content).toHaveLength(MAX_PDF_PAGES + 1);
    expect(content[0]).toMatchObject({ type: 'text', text: expect.stringContaining(`has ${MAX_PDF_PAGES + 1} pages`) });
  });
});
