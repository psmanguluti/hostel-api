import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../../settings/application/settings.service';
import { MediaAsset } from '../domain/media-asset.entity';
import { StorageProvider } from '../domain/storage.provider';
import { thumbKeyFor } from '../domain/thumb-key';

export interface ProcessResult {
  size: number;
  meta: { thumbKey: string; width: number; height: number };
}

/**
 * After an upload is confirmed: re-encodes the picture (removes EXIF and GPS data, fixes rotation, caps the
 * dimensions) and creates a small WebP thumbnail. Uses `sharp`; if it is not installed or a file cannot be
 * decoded (for example HEIC on some platforms) the original is kept and nothing fails.
 */
@Injectable()
export class ImageProcessor {
  private readonly logger = new Logger('ImageProcessor');
  private sharp: any;
  private sharpLoaded = false;

  constructor(
    private readonly storage: StorageProvider,
    private readonly settings: SettingsService,
  ) {}

  private loadSharp() {
    if (this.sharpLoaded) return this.sharp;
    this.sharpLoaded = true;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      this.sharp = require('sharp');
    } catch {
      this.logger.warn('sharp is not installed: pictures are stored as uploaded (no thumbnails, EXIF kept)');
    }
    return this.sharp;
  }

  async process(asset: MediaAsset): Promise<ProcessResult | null> {
    const cfg = await this.settings.get<{ enabled: boolean; maxDimension: number; thumbWidth: number; quality: number }>('media.processing');
    if (!cfg.enabled || !asset.mimeType.startsWith('image/')) return null;
    const sharp = this.loadSharp();
    if (!sharp) return null;

    try {
      const original: Buffer = await this.storage.read(asset.storageKey);
      const base = () => sharp(original, { failOn: 'none' }).rotate(); // rotate() applies EXIF orientation; metadata is dropped on output
      const pipeline = base().resize({ width: cfg.maxDimension, height: cfg.maxDimension, fit: 'inside', withoutEnlargement: true });

      let encoded = pipeline;
      if (asset.mimeType === 'image/jpeg') encoded = pipeline.jpeg({ quality: cfg.quality, mozjpeg: true });
      else if (asset.mimeType === 'image/png') encoded = pipeline.png({ compressionLevel: 9 });
      else if (asset.mimeType === 'image/webp') encoded = pipeline.webp({ quality: cfg.quality });
      const { data, info } = await encoded.toBuffer({ resolveWithObject: true });

      const thumb: Buffer = await base()
        .resize({ width: cfg.thumbWidth, withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer();

      const thumbKey = thumbKeyFor(asset.storageKey);
      await this.storage.write(asset.storageKey, data, asset.mimeType);
      await this.storage.write(thumbKey, thumb, 'image/webp');
      return { size: data.length, meta: { thumbKey, width: info.width, height: info.height } };
    } catch (e: any) {
      this.logger.warn(`Could not process ${asset.storageKey}: ${e?.message}. Keeping the original.`);
      return null;
    }
  }
}
