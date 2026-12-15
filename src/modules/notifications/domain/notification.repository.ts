import { Page } from '../../../common/domain/base.repository';
import { Notification } from './notification.entity';

export abstract class NotificationRepository {
  abstract create(data: Partial<Notification>): Promise<Notification>;
  abstract listForUser(userId: string, opts: { unreadOnly?: boolean; page: number; limit: number }): Promise<Page<Notification>>;
  abstract unreadCount(userId: string): Promise<number>;
  abstract markRead(id: string, userId: string): Promise<boolean>;
  abstract markAllRead(userId: string): Promise<number>;
}
