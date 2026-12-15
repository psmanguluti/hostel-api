import {
  Controller, ForbiddenException, Get, NotFoundException, Param, PayloadTooLargeException, Put, Query, Req, Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { Readable } from 'stream';
import { Public } from '../../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { SettingsService } from '../../settings/application/settings.service';
import { MediaAssetRepository } from '../domain/media-asset.repository';
import { StorageProvider } from '../domain/storage.provider';
import { LocalStorageProvider } from '../infrastructure/local-storage.provider';

/**
 * Endpoints used ONLY by the local (development) storage driver. Access is controlled by HMAC
 * signed, expiring URLs. With the S3 driver these routes answer 404.
 */
@ApiExcludeController()
@Controller('media')
export class LocalMediaController {
  constructor(
    private readonly storage: StorageProvider,
    private readonly repo: MediaAssetRepository,
    private readonly settings: SettingsService,
  ) {}

  private local(): LocalStorageProvider {
    if (!(this.storage instanceof LocalStorageProvider)) throw new NotFoundException();
    return this.storage;
  }

  @Public()
  @Put('local-upload')
  async upload(@Query('key') key: string, @Query('exp') exp: string, @Query('sig') sig: string, @Req() req: Request) {
    const local = this.local();
    if (!local.verify('put', key, Number(exp), sig)) throw new ForbiddenException('Invalid or expired upload link');
    const limits = await this.settings.get<any>('media.limits');
    try {
      await local.save(key, req as unknown as Readable, limits.maxFileMb * 1024 * 1024);
    } catch (e: any) {
      if (e?.message === 'FILE_TOO_LARGE') throw new PayloadTooLargeException(`File is larger than ${limits.maxFileMb} MB`);
      throw e;
    }
    return { uploaded: true };
  }

  @Public()
  @Get('local-file')
  file(@Query('key') key: string, @Query('exp') exp: string, @Query('sig') sig: string, @Res() res: Response) {
    const local = this.local();
    if (!local.verify('get', key, Number(exp), sig)) throw new ForbiddenException('Invalid or expired link');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(local.pathFor(key));
  }

  @Public()
  @Get('public/:id')
  async publicFile(@Param('id', ParseObjectIdPipe) id: string, @Query('thumb') thumb: string, @Res() res: Response) {
    const local = this.local();
    const asset = await this.repo.findById(id);
    if (!asset || asset.visibility !== 'public' || asset.status !== 'ready') throw new NotFoundException();
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(local.pathFor(thumb && asset.thumbKey ? asset.thumbKey : asset.storageKey));
  }
}
