import { constants, promises as fs } from 'fs';
import { createHash, randomBytes } from 'crypto';
import { join, resolve } from 'path';
import * as sharp from 'sharp';

export const IMAGE_NAME = /^[a-f0-9]{64}\.jpeg$/;
const MAX_INPUT = 20 * 1024 * 1024;
const MAX_CACHE = 1024 * 1024 * 1024;
const GRACE = 7 * 24 * 60 * 60 * 1000;
const VERSION = 'jpeg-v1-1080-contain-white-q90-444';
const HOSTS = new Set(['amolbooks.com', 'www.amolbooks.com', 'apisub.amolbooks.com']);

export function localImageName(input: unknown): string {
  if (typeof input !== 'string' || !input.trim()) throw new Error('missing-image');
  let url: URL;
  try { url = new URL(input, 'https://amolbooks.com/'); } catch { throw new Error('invalid-image-url'); }
  if (!['http:', 'https:'].includes(url.protocol) || !HOSTS.has(url.hostname) || url.port || url.username || url.password) throw new Error('non-local-image');
  const match = /^\/(?:api\/)?upload\/images\/([^/]+)$/.exec(url.pathname);
  if (!match) throw new Error('unsupported-image-path');
  const name = decodeURIComponent(match[1]);
  if (!name || name.startsWith('.') || /[/\\\x00-\x1f]/.test(name) || !/\.(?:jpe?g|png|webp|avif|heic|heif|gif|tiff?|bmp)$/i.test(name)) throw new Error('invalid-image-name');
  return name;
}

export class CatalogImages {
  private memo = new Map<string, { fingerprint: string; filename: string }>();
  private bytes = 0;
  private root: string;

  constructor(private readonly sourceDir: string, readonly cacheDir: string) {}

  async prepare() {
    await fs.mkdir(this.cacheDir, { recursive: true, mode: 0o750 });
    this.root = await fs.realpath(this.sourceDir);
    this.bytes = 0;
    for (const name of await fs.readdir(this.cacheDir)) {
      const file = join(this.cacheDir, name);
      if (/^[a-f0-9]{64}\.jpeg\.[a-f0-9]{16}\.tmp$/.test(name)) {
        const stat = await fs.lstat(file);
        if (stat.isFile() && Date.now() - stat.mtimeMs > 86400000) await fs.unlink(file);
        continue;
      }
      if (!IMAGE_NAME.test(name)) continue;
      const stat = await fs.lstat(file);
      if (stat.isFile()) this.bytes += stat.size;
    }
  }

  async convert(input: unknown): Promise<string> {
    const name = localImageName(input);
    const source = join(this.root, name);
    const handle = await fs.open(source, constants.O_RDONLY | constants.O_NOFOLLOW);
    let buffer: Buffer;
    let fingerprint: string;
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || !stat.size || stat.size > MAX_INPUT) throw new Error('invalid-image-size');
      fingerprint = [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
      const prior = this.memo.get(name);
      if (prior?.fingerprint === fingerprint && await this.exists(prior.filename)) return prior.filename;
      buffer = Buffer.alloc(stat.size);
      const { bytesRead } = await handle.read(buffer, 0, stat.size, 0);
      if (bytesRead !== stat.size) throw new Error('source-changed');
      const after = await handle.stat();
      if (after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) throw new Error('source-changed');
    } finally { await handle.close(); }
    const filename = createHash('sha256').update(VERSION).update(buffer).digest('hex') + '.jpeg';
    const destination = join(this.cacheDir, filename);
    let valid = false;
    if (await this.exists(filename)) {
      try {
        const meta = await sharp(destination).metadata();
        valid = meta.format === 'jpeg' && meta.width === 1080 && meta.height === 1080;
      } catch { /* regenerate a damaged derivative */ }
      if (!valid) {
        const old = await fs.lstat(destination);
        await fs.unlink(destination);
        this.bytes = Math.max(0, this.bytes - old.size);
      }
    }
    if (!valid) {
      const jpeg = await sharp(buffer, { limitInputPixels: 40000000, failOn: 'error' })
        .rotate().resize(1080, 1080, { fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' }).toColourspace('srgb')
        .jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
      if (this.bytes + jpeg.length > MAX_CACHE) throw new Error('cache-capacity-exceeded');
      const temp = destination + '.' + randomBytes(8).toString('hex') + '.tmp';
      try { await fs.writeFile(temp, jpeg, { flag: 'wx', mode: 0o640 }); await fs.rename(temp, destination); }
      finally { await fs.unlink(temp).catch(() => undefined); }
      this.bytes += jpeg.length;
    }
    this.memo.set(name, { fingerprint, filename });
    return filename;
  }

  async exists(filename: string) {
    if (!IMAGE_NAME.test(filename)) return false;
    try { const stat = await fs.lstat(join(this.cacheDir, filename)); return stat.isFile() && stat.size > 0; }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }

  // Keep recently advertised URLs available while crawlers ingest the feed.
  async prune(active: Set<string>) {
    const now = Date.now();
    for (const [name, memo] of this.memo) {
      if (!active.has(memo.filename)) this.memo.delete(name);
    }
    for (const name of await fs.readdir(this.cacheDir)) {
      if (!IMAGE_NAME.test(name)) continue;
      const file = join(this.cacheDir, name);
      const stat = await fs.lstat(file);
      if (!stat.isFile()) continue;
      if (active.has(name)) {
        // Mark last advertised (mtime only; the filename is content-addressed).
        if (now - stat.mtimeMs > 86400000) await fs.utimes(file, now / 1000, now / 1000);
      } else if (now - stat.mtimeMs > GRACE) {
        await fs.unlink(file);
        this.bytes = Math.max(0, this.bytes - stat.size);
      }
    }
  }

  path(filename: string) {
    if (!IMAGE_NAME.test(filename)) throw new Error('invalid-image-key');
    return resolve(this.cacheDir, filename);
  }
}
