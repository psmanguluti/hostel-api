import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { SettingsService } from '../../settings/application/settings.service';
import { MediaAsset, MediaOwnerType } from '../domain/media-asset.entity';
import { MediaAssetRepository } from '../domain/media-asset.repository';
import { StorageProvider } from '../domain/storage.provider';
import { MediaView, RequestUploadDto } from './dto/media.dto';
import { ImageProcessor } from './image-processor.service';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

@Injectable()
export class MediaService {
  constructor(
    private readonly repo: MediaAssetRepository,
    private readonly storage: StorageProvider,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
    private readonly images: ImageProcessor,
  ) {}

  private get ttl(): number {
    return this.config.get<number>('storage.signedUrlTtlSeconds') ?? 900;
  }

  /** Step 1 of an upload: validates the request and returns a short-lived upload URL. */
  async requestUpload(user: AuthUser, dto: RequestUploadDto) {
    const limits = await this.settings.get<any>('media.limits');
    if (!limits.allowedMimeTypes.includes(dto.mimeType)) {
      throw new BadRequestException(`File type ${dto.mimeType} is not allowed`);
    }
    if (dto.size > limits.maxFileMb * 1024 * 1024) {
      throw new BadRequestException(`File is larger than ${limits.maxFileMb} MB`);
    }
    if (dto.ownerId) {
      const max = limits.maxPerOwner?.[dto.ownerType];
      if (max && (await this.repo.countByOwner(dto.ownerType, dto.ownerId)) >= max) {
        throw new BadRequestException(`Maximum of ${max} pictures reached`);
      }
    }
    const isStaff = hasPermission(user.permissions, PERMISSIONS.MEDIA_READ_ANY);
    const visibility =
      dto.visibility === 'public' && isStaff && ['hostel', 'room'].includes(dto.ownerType) ? 'public' : 'private';

    const now = new Date();
    const key = `${dto.ownerType}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${randomUUID()}.${EXT[dto.mimeType] ?? 'bin'}`;
    const asset = await this.repo.create({
      ownerType: dto.ownerType,
      ownerId: dto.ownerId,
      storageKey: key,
      originalName: dto.fileName.replace(/[^\w.\- ]+/g, '_').slice(0, 120),
      mimeType: dto.mimeType,
      size: dto.size,
      visibility,
      status: 'pending',
      uploadedBy: user.id,
    });
    const upload = await this.storage.createUploadUrl({ key, mimeType: dto.mimeType, expiresInSec: this.ttl });
    return { assetId: asset.id, upload, expiresIn: this.ttl, visibility };
  }

  /** Step 3: the client calls this after uploading to the URL from step 1. */
  async confirm(user: AuthUser, id: string): Promise<MediaView> {
    const asset = await this.getAsset(id);
    this.assertCanManage(user, asset);
    if (asset.status === 'ready') return this.toView(asset);

    const head = await this.storage.exists(asset.storageKey);
    if (!head.exists) throw new BadRequestException('The file has not been uploaded yet');
    const limits = await this.settings.get<any>('media.limits');
    if (head.size && head.size > limits.maxFileMb * 1024 * 1024) {
      await this.storage.delete(asset.storageKey);
      await this.repo.delete(id);
      throw new BadRequestException(`File is larger than ${limits.maxFileMb} MB`);
    }
    const processed = await this.images.process(asset);
    const updated = await this.repo.update(id, { status: 'ready', size: processed?.size ?? head.size ?? asset.size, ...(processed?.meta ?? {}) });
    return this.toView(updated);
  }

  /** Signed or public URL for one asset, after checking the caller may see it. */
  async urlFor(user: AuthUser | undefined, id: string): Promise<MediaView> {
    const asset = await this.getAsset(id);
    if (asset.status !== 'ready') throw new NotFoundException('Media not found');
    const isStaff = user && hasPermission(user.permissions, PERMISSIONS.MEDIA_READ_ANY);
    if (asset.visibility !== 'public' && !isStaff && asset.uploadedBy !== user?.id) {
      throw new ForbiddenException('You cannot view this file');
    }
    return this.toView(asset);
  }

  /** Resolves views for ids WITHOUT permission checks. Callers must authorise access first. */
  async resolve(ids: string[] | undefined): Promise<MediaView[]> {
    if (!ids?.length) return [];
    const assets = await this.repo.findByIds(ids);
    const order = new Map(ids.map((id, i) => [String(id), i]));
    return Promise.all(
      assets
        .filter((a) => a.status === 'ready')
        .sort((a, b) => order.get(a.id) - order.get(b.id))
        .map((a) => this.toView(a)),
    );
  }

  /** Public pictures only (used by anonymous hostel and room pages). */
  async resolvePublic(ids: string[] | undefined): Promise<MediaView[]> {
    if (!ids?.length) return [];
    const assets = (await this.repo.findByIds(ids)).filter((a) => a.visibility === 'public');
    return this.resolve(assets.map((a) => a.id)).then((views) => views.filter((v) => ids.includes(v.id)));
  }

  /** Links uploaded assets to their owner after checking they belong to the caller. */
  async attach(user: AuthUser, ids: string[], ownerType: MediaOwnerType, ownerId: string): Promise<void> {
    if (!ids?.length) return;
    const unique = Array.from(new Set(ids));
    const assets = await this.repo.findByIds(unique);
    if (assets.length !== unique.length) throw new BadRequestException('One or more pictures were not found');
    const isStaff = hasPermission(user.permissions, PERMISSIONS.MEDIA_READ_ANY);
    for (const a of assets) {
      if (a.ownerType !== ownerType) throw new BadRequestException(`Picture ${a.id} is not a ${ownerType} picture`);
      if (a.status !== 'ready') throw new BadRequestException(`Picture ${a.id} has not finished uploading`);
      if (a.uploadedBy !== user.id && !isStaff) throw new ForbiddenException('You can only attach your own pictures');
      if (a.ownerId && a.ownerId !== ownerId) throw new BadRequestException(`Picture ${a.id} belongs to something else`);
    }
    const limits = await this.settings.get<any>('media.limits');
    const max = limits.maxPerOwner?.[ownerType];
    if (max) {
      const existing = await this.repo.countByOwner(ownerType, ownerId);
      const fresh = assets.filter((a) => !a.ownerId).length;
      if (existing + fresh > max) throw new BadRequestException(`Maximum of ${max} pictures allowed`);
    }
    await this.repo.setOwner(unique, ownerId);
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const asset = await this.getAsset(id);
    if (asset.uploadedBy !== user.id && !hasPermission(user.permissions, PERMISSIONS.MEDIA_DELETE)) {
      throw new ForbiddenException('You cannot delete this file');
    }
    await this.storage.delete(asset.storageKey);
    if (asset.thumbKey) await this.storage.delete(asset.thumbKey);
    await this.repo.delete(id);
  }

  // ---------- helpers ----------
  private async getAsset(id: string): Promise<MediaAsset> {
    const asset = await this.repo.findById(id);
    if (!asset) throw new NotFoundException('Media not found');
    return asset;
  }

  private assertCanManage(user: AuthUser, asset: MediaAsset) {
    if (asset.uploadedBy !== user.id && !hasPermission(user.permissions, PERMISSIONS.MEDIA_READ_ANY)) {
      throw new ForbiddenException('You cannot manage this file');
    }
  }

  private async toView(asset: MediaAsset): Promise<MediaView> {
    const isPublic = asset.visibility === 'public';
    const url = isPublic
      ? this.storage.publicUrl({ key: asset.storageKey, assetId: asset.id })
      : await this.storage.createReadUrl({ key: asset.storageKey, expiresInSec: this.ttl });
    const thumbUrl = !asset.thumbKey
      ? url
      : isPublic
        ? this.storage.publicUrl({ key: asset.thumbKey, assetId: asset.id, thumb: true })
        : await this.storage.createReadUrl({ key: asset.thumbKey, expiresInSec: this.ttl });
    return {
      id: asset.id, url, thumbUrl, width: asset.width, height: asset.height,
      mimeType: asset.mimeType, originalName: asset.originalName, visibility: asset.visibility,
    };
  }
}
