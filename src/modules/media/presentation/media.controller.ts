import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../common/auth/auth-user';
import { PERMISSIONS } from '../../../common/auth/permissions';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe';
import { RequestUploadDto } from '../application/dto/media.dto';
import { MediaService } from '../application/media.service';

@ApiTags('Media')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('upload-url')
  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @ApiOperation({
    summary: 'Step 1: ask for an upload URL',
    description:
      'Returns { assetId, upload: { url, method, headers } }. Upload the file bytes to that URL with the given method and headers, then call POST /media/{id}/confirm.',
  })
  requestUpload(@CurrentUser() user: AuthUser, @Body() dto: RequestUploadDto) {
    return this.media.requestUpload(user, dto);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @ApiOperation({ summary: 'Step 3: confirm the file reached storage' })
  confirm(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.media.confirm(user, id);
  }

  @Get(':id/url')
  @ApiOperation({ summary: 'Get a (signed) URL to view a file you are allowed to see' })
  url(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.media.urlFor(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a file (uploader or staff with media:delete)' })
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    await this.media.remove(user, id);
  }
}
