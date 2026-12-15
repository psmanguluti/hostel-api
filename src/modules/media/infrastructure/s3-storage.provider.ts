import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { StorageProvider, UploadTarget } from '../domain/storage.provider';

export interface S3Options {
  endpoint: string;
  publicEndpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  publicBaseUrl: string;
}

/**
 * S3 compatible storage (MinIO in Docker, Cloudflare R2, Backblaze B2, AWS S3).
 * Two clients: one for server-side calls (internal endpoint) and one used only for
 * signing URLs with the endpoint the browser can reach.
 */
export class S3StorageProvider extends StorageProvider {
  private readonly client: S3Client;
  private readonly signer: S3Client;

  constructor(private readonly o: S3Options) {
    super();
    const credentials = { accessKeyId: o.accessKeyId, secretAccessKey: o.secretAccessKey };
    const base = { region: o.region, credentials, forcePathStyle: o.forcePathStyle };
    this.client = new S3Client({ ...base, endpoint: o.endpoint || undefined });
    this.signer = new S3Client({ ...base, endpoint: o.publicEndpoint || o.endpoint || undefined });
  }

  async createUploadUrl(p: { key: string; mimeType: string; expiresInSec: number }): Promise<UploadTarget> {
    const url = await getSignedUrl(
      this.signer,
      new PutObjectCommand({ Bucket: this.o.bucket, Key: p.key, ContentType: p.mimeType }),
      { expiresIn: p.expiresInSec },
    );
    return { url, method: 'PUT', headers: { 'Content-Type': p.mimeType } };
  }

  createReadUrl(p: { key: string; expiresInSec: number }): Promise<string> {
    return getSignedUrl(this.signer, new GetObjectCommand({ Bucket: this.o.bucket, Key: p.key }), {
      expiresIn: p.expiresInSec,
    });
  }

  publicUrl(p: { key: string }): string {
    return `${this.o.publicBaseUrl.replace(/\/$/, '')}/${p.key}`;
  }

  async exists(key: string) {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.o.bucket, Key: key }));
      return { exists: true, size: head.ContentLength };
    } catch {
      return { exists: false };
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.o.bucket, Key: key }));
  }

  async read(key: string): Promise<Buffer> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.o.bucket, Key: key }));
    return Buffer.from(await res.Body.transformToByteArray());
  }

  async write(key: string, data: Buffer, mimeType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({ Bucket: this.o.bucket, Key: key, Body: data, ContentType: mimeType }));
  }
}
