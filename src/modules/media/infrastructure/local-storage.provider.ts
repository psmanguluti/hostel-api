import { createHmac, timingSafeEqual } from 'crypto';
import { createWriteStream, promises as fs } from 'fs';
import { dirname, resolve } from 'path';
import { pipeline } from 'stream/promises';
import { Readable, Transform } from 'stream';
import { StorageProvider, UploadTarget } from '../domain/storage.provider';

/** Development storage: files on local disk, access protected by short-lived HMAC signed URLs. */
export class LocalStorageProvider extends StorageProvider {
  private readonly root: string;

  constructor(
    dir: string,
    private readonly apiBaseUrl: string,
    private readonly secret: string,
  ) {
    super();
    this.root = resolve(dir);
  }

  private sign(op: 'put' | 'get', key: string, exp: number): string {
    return createHmac('sha256', this.secret).update(`${op}:${key}:${exp}`).digest('base64url');
  }

  verify(op: 'put' | 'get', key: string, exp: number, sig: string): boolean {
    if (!key || !sig || !exp || exp < Math.floor(Date.now() / 1000)) return false;
    const expected = Buffer.from(this.sign(op, key, exp));
    const given = Buffer.from(sig);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  /** Resolves a storage key to a path and blocks path traversal. */
  pathFor(key: string): string {
    if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || key.includes('..')) throw new Error('Invalid storage key');
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root)) throw new Error('Invalid storage key');
    return p;
  }

  private signedUrl(op: 'put' | 'get', key: string, expiresInSec: number): string {
    const exp = Math.floor(Date.now() / 1000) + expiresInSec;
    const route = op === 'put' ? 'local-upload' : 'local-file';
    return `${this.apiBaseUrl}/api/v1/media/${route}?key=${encodeURIComponent(key)}&exp=${exp}&sig=${this.sign(op, key, exp)}`;
  }

  async createUploadUrl(p: { key: string; mimeType: string; expiresInSec: number }): Promise<UploadTarget> {
    return { url: this.signedUrl('put', p.key, p.expiresInSec), method: 'PUT', headers: { 'Content-Type': p.mimeType } };
  }

  async createReadUrl(p: { key: string; expiresInSec: number }): Promise<string> {
    return this.signedUrl('get', p.key, p.expiresInSec);
  }

  publicUrl(p: { key: string; assetId: string; thumb?: boolean }): string {
    return `${this.apiBaseUrl}/api/v1/media/public/${p.assetId}${p.thumb ? '?thumb=1' : ''}`;
  }

  async read(key: string): Promise<Buffer> {
    return fs.readFile(this.pathFor(key));
  }

  async write(key: string, data: Buffer, _mimeType: string): Promise<void> {
    const target = this.pathFor(key);
    await fs.mkdir(dirname(target), { recursive: true });
    await fs.writeFile(target, data);
  }

  async exists(key: string) {
    try {
      const st = await fs.stat(this.pathFor(key));
      return { exists: true, size: st.size };
    } catch {
      return { exists: false };
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await fs.unlink(this.pathFor(key));
    } catch {
      /* already gone */
    }
  }

  /** Streams an upload to disk, aborting and cleaning up when it exceeds maxBytes. */
  async save(key: string, input: Readable, maxBytes: number): Promise<number> {
    const target = this.pathFor(key);
    await fs.mkdir(dirname(target), { recursive: true });
    let total = 0;
    const limiter = new Transform({
      transform(chunk, _enc, cb) {
        total += chunk.length;
        if (total > maxBytes) return cb(new Error('FILE_TOO_LARGE'));
        cb(null, chunk);
      },
    });
    try {
      await pipeline(input, limiter, createWriteStream(target));
    } catch (e) {
      await fs.unlink(target).catch(() => undefined);
      throw e;
    }
    return total;
  }
}
