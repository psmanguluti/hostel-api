export interface UploadTarget {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
}

/**
 * Port for file storage. Implementations: LocalStorageProvider (development) and
 * S3StorageProvider (MinIO, Cloudflare R2, Backblaze B2, AWS S3).
 */
export abstract class StorageProvider {
  abstract createUploadUrl(p: { key: string; mimeType: string; expiresInSec: number }): Promise<UploadTarget>;
  abstract createReadUrl(p: { key: string; expiresInSec: number }): Promise<string>;
  /** Stable URL for public assets (hostel and room pictures). */
  abstract publicUrl(p: { key: string; assetId: string; thumb?: boolean }): string;
  abstract exists(key: string): Promise<{ exists: boolean; size?: number }>;
  abstract delete(key: string): Promise<void>;
  abstract read(key: string): Promise<Buffer>;
  abstract write(key: string, data: Buffer, mimeType: string): Promise<void>;
}
