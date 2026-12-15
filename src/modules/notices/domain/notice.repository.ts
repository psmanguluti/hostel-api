import { BaseRepository } from '../../../common/domain/base.repository';
import { Notice } from './notice.entity';

export abstract class NoticeRepository extends BaseRepository<Notice> {}
