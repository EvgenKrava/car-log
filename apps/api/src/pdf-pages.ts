import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import type Anthropic from '@anthropic-ai/sdk';
import type { PDFiumLibrary } from '@hyzyla/pdfium';

// Qwen reads images but not PDFs, so a PDF is drawn page by page before the request goes out.

type CreateParams = Anthropic.MessageCreateParamsNonStreaming;

// Enough for the small print of an A4 invoice; one page is about 2,800 input tokens.
const LONG_SIDE_PX = 2000;
// Every page is an image the model has to read within the scan request's time.
export const MAX_PDF_PAGES = 8;

export type PdfPages = { pages: Buffer[]; pageCount: number };

// `pnpm bundle` puts the WebAssembly file next to the handler; tests and local runs take it
// from the package. It stays out of the bundle, so a cold start does not pay for it.
const wasmPath = (): string => (
  process.env.LAMBDA_TASK_ROOT
    ? join(process.env.LAMBDA_TASK_ROOT, 'pdfium.wasm')
    : createRequire(join(process.cwd(), 'package.json')).resolve('@hyzyla/pdfium/pdfium.wasm')
);

let library: Promise<PDFiumLibrary> | undefined;
function pdfium(): Promise<PDFiumLibrary> {
  library ??= (async () => {
    const { PDFiumLibrary: Library } = await import('@hyzyla/pdfium');
    return Library.init({ wasmBinary: await readFile(wasmPath()) });
  })().catch((err: unknown) => {
    library = undefined;
    throw err;
  });
  return library;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

// 8-bit grayscale PNG: colour says nothing on an invoice and would cost four times the memory.
export function grayPng(width: number, height: number, pixels: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  // Each row starts with its filter byte, 0 = none.
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    rows.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rows, { level: 3 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function renderPdf(pdf: Uint8Array): Promise<PdfPages> {
  const document = await (await pdfium()).loadDocument(pdf);
  try {
    const pageCount = document.getPageCount();
    const pages: Buffer[] = [];
    for (let i = 0; i < Math.min(pageCount, MAX_PDF_PAGES); i += 1) {
      const page = document.getPage(i);
      try {
        const { originalWidth, originalHeight } = page.getOriginalSize();
        const { width, height, data } = await page.render({
          scale: LONG_SIDE_PX / Math.max(originalWidth, originalHeight, 1),
          colorSpace: 'Gray',
          render: 'bitmap',
        });
        pages.push(grayPng(width, height, data));
      } finally {
        page.close();
      }
    }
    return { pages, pageCount };
  } finally {
    document.destroy();
  }
}

// Every round of a chat turn carries the same files again, so the last few stay drawn.
const CACHED_FILES = 3;
const drawn = new Map<string, Promise<PdfPages>>();

function renderOnce(base64: string): Promise<PdfPages> {
  const key = createHash('sha256').update(base64).digest('hex');
  const hit = drawn.get(key);
  if (hit) return hit;
  const pages = renderPdf(Buffer.from(base64, 'base64'));
  drawn.set(key, pages);
  pages.catch(() => drawn.delete(key));
  const oldest = drawn.keys().next().value;
  if (drawn.size > CACHED_FILES && oldest !== undefined) drawn.delete(oldest);
  return pages;
}

async function pageBlocks(block: Anthropic.ContentBlockParam): Promise<Anthropic.ContentBlockParam[]> {
  if (block.type !== 'document' || block.source.type !== 'base64') return [block];
  const { pages, pageCount } = await renderOnce(block.source.data);
  return [
    ...(pageCount > pages.length
      ? [{ type: 'text' as const, text: `The attached PDF has ${pageCount} pages; only the first ${pages.length} are shown. Say so if it matters.` }]
      : []),
    ...pages.map((png): Anthropic.ImageBlockParam => ({
      type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.toString('base64') },
    })),
  ];
}

// The same request with every PDF replaced by pictures of its pages.
export async function pdfsAsImages<T extends Pick<CreateParams, 'messages'>>(params: T): Promise<T> {
  const messages: Anthropic.MessageParam[] = [];
  for (const message of params.messages) {
    if (typeof message.content === 'string' || !message.content.some((b) => b.type === 'document')) {
      messages.push(message);
      continue;
    }
    const content: Anthropic.ContentBlockParam[] = [];
    for (const block of message.content) content.push(...await pageBlocks(block));
    messages.push({ ...message, content });
  }
  return { ...params, messages };
}
