import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** Where the shop keeps its sample PDFs. Only a file name comes from the visitor, never an address. */
const FILES = process.env.SAMPLE_FILES_URL || 'https://apisub.amolbooks.com/api/upload/files';
const KEEP = path.join(process.cwd(), '.next/cache/first-pages');
const PDFJS = path.join(process.cwd(), 'node_modules/pdfjs-dist');
const WIDTH = 560;
const MAX_BYTES = 40 * 1024 * 1024;
const RETRY_AFTER = 60 * 60 * 1000;
/** Pages past the first are only asked for by the opened book on package pages. */
export const LAST_PAGE = 9;

const working = new Map<string, Promise<Buffer | null>>();
const failed = new Map<string, number>();
let last: Promise<unknown> = Promise.resolve();

const keptAt = (file: string, page: number) => path.join(KEEP, page > 1 ? `${file}.p${page}.webp` : `${file}.webp`);

/** Draws the given pages, leaving out those the file does not have, and keeps them on disk. */
async function draw(file: string, pages: number[]): Promise<Map<number, Buffer>> {
  const res = await fetch(`${FILES}/${file}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  if (Number(res.headers.get('content-length')) > MAX_BYTES) throw new Error(`${file}: too large`);
  const task = getDocument({
    data: new Uint8Array(await res.arrayBuffer()),
    isEvalSupported: false,
    verbosity: 0,
    cMapUrl: `${PDFJS}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS}/standard_fonts/`,
    wasmUrl: `${PDFJS}/wasm/`,
  });
  try {
    const pdf = await task.promise;
    const drawn = new Map<number, Buffer>();
    for (const n of pages.filter((v) => v <= pdf.numPages)) {
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
      const canvas = createCanvas(WIDTH, Math.min(1600, Math.round(viewport.height)));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: null, canvasContext: context as unknown as CanvasRenderingContext2D, viewport }).promise;
      const picture = await canvas.encode('webp', 80);
      drawn.set(n, picture);
      const part = `${keptAt(file, n)}.${process.pid}.part`;
      await mkdir(KEEP, { recursive: true }).then(() => writeFile(part, picture)).then(() => rename(part, keptAt(file, n))).catch(() => undefined);
    }
    return drawn;
  } finally {
    await task.destroy();
  }
}

/**
 * A small picture of one page of a sample PDF, or null when there is none. The first page is drawn by
 * itself, the later ones together. Each is drawn once, one file at a time, and kept on disk; upload
 * names are unique, so a kept picture never goes out of date.
 */
export function samplePage(file: string, page = 1): Promise<Buffer | null> {
  const key = `${file}#${page}`;
  const running = working.get(key);
  if (running) return running;
  const kept = keptAt(file, page);
  const job = (async () => {
    const ready = await readFile(kept).catch(() => null);
    if (ready) return ready;
    if (Date.now() - (failed.get(key) ?? 0) < RETRY_AFTER) return null;
    const turn = last.then(async () => {
      // The page before this one may have drawn it too, while this one waited.
      const now = page > 1 ? await readFile(kept).catch(() => null) : null;
      if (now) return now;
      const picture = (await draw(file, page > 1 ? Array.from({ length: LAST_PAGE - 1 }, (_, i) => i + 2) : [1])).get(page);
      if (!picture) throw new Error(`${file}: no page ${page}`);
      return picture;
    });
    last = turn.catch(() => null);
    try {
      return await turn;
    } catch {
      if (failed.size > 2000) failed.clear();
      failed.set(key, Date.now());
      return null;
    }
  })().finally(() => working.delete(key));
  working.set(key, job);
  return job;
}
