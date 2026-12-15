import { Injectable, Logger } from '@nestjs/common';
import { Page } from '../../../common/domain/base.repository';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { User } from '../../users/domain/user.entity';
import { Channel, DeliveryRecord, Notification } from '../domain/notification.entity';
import { NotificationRepository } from '../domain/notification.repository';
import { EmailProvider, SmsProvider } from '../domain/providers';
import { renderTemplate } from '../domain/template';

interface Template { subject: string; body: string; channels: Channel[] }

/**
 * Sends event based messages. Templates, channels and per-user preferences all come from settings or the user
 * profile. Delivery problems are logged and recorded but NEVER thrown, so a failed SMS cannot break a payment.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  constructor(
    private readonly repo: NotificationRepository,
    private readonly settings: SettingsService,
    private readonly users: UsersService,
    private readonly email: EmailProvider,
    private readonly sms: SmsProvider,
  ) {}

  /** Notify specific users (ids). Recipients that cannot be found are skipped. */
  async notify(event: string, userIds: string[], data: Record<string, any> = {}, opts: { hostelId?: string } = {}): Promise<void> {
    try {
      const unique = Array.from(new Set(userIds.filter(Boolean).map(String)));
      if (!unique.length) return;
      const recipients = await this.users.getMany(unique);
      await Promise.allSettled(recipients.map((u) => this.deliver(event, u, data, opts.hostelId)));
    } catch (e: any) {
      this.logger.error(`notify(${event}) failed: ${e?.message}`);
    }
  }

  /** Notify the staff of a hostel who hold a permission (e.g. complaints:manage). */
  async notifyStaff(event: string, hostelId: string, permission: string, data: Record<string, any> = {}): Promise<void> {
    try {
      const globalRoles = await this.settings.get<string[]>('access.globalRoles');
      const staff = await this.users.staffFor(hostelId, permission, globalRoles);
      await Promise.allSettled(staff.map((u) => this.deliver(event, u, data, hostelId)));
    } catch (e: any) {
      this.logger.error(`notifyStaff(${event}) failed: ${e?.message}`);
    }
  }

  private async deliver(event: string, user: User, data: Record<string, any>, hostelId?: string): Promise<void> {
    const templates = await this.settings.get<Record<string, Template>>('notifications.templates', hostelId);
    const template = templates[event];
    if (!template) {
      this.logger.debug(`No template for event "${event}"`);
      return;
    }
    const enabled = await this.settings.get<Record<Channel, boolean>>('notifications.channels');
    const prefs = user.notificationPrefs ?? {};
    const vars = { name: user.fullName, ...data };
    const title = renderTemplate(template.subject, vars);
    const body = renderTemplate(template.body, vars);

    const deliveries: DeliveryRecord[] = [];
    for (const channel of template.channels) {
      const at = new Date();
      if (!enabled[channel] || prefs[channel] === false) {
        deliveries.push({ channel, status: 'skipped', at });
        continue;
      }
      try {
        if (channel === 'email') {
          if (!user.email) throw new Error('no e-mail address');
          await this.withRetry(() => this.email.send({ to: user.email, subject: title, text: body }));
        } else if (channel === 'sms') {
          if (!user.phone) throw new Error('no phone number');
          await this.withRetry(() => this.sms.send({ to: user.phone, message: `${title}: ${body}`.slice(0, 480) }));
        }
        deliveries.push({ channel, status: 'sent', at });
      } catch (e: any) {
        this.logger.warn(`${channel} to ${user.id} failed for "${event}": ${e?.message}`);
        deliveries.push({ channel, status: 'failed', error: String(e?.message ?? e).slice(0, 200), at });
      }
    }
    // The in-app record is always kept (unless the in-app channel is off) so the user can see history.
    if (template.channels.includes('inapp') && enabled.inapp && prefs.inapp !== false) {
      await this.repo.create({ userId: user.id, event, title, body, data: this.safeData(data), deliveries });
    }
  }

  private async withRetry(fn: () => Promise<void>, attempts = 2): Promise<void> {
    for (let i = 1; ; i++) {
      try {
        return await fn();
      } catch (e) {
        if (i >= attempts) throw e;
        await new Promise((r) => setTimeout(r, 500 * i));
      }
    }
  }

  /** Only small, plain values are stored with the notification (ids for deep links, reference numbers). */
  private safeData(data: Record<string, any>) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(data)) {
      if (['string', 'number', 'boolean'].includes(typeof v)) out[k] = typeof v === 'string' ? v.slice(0, 200) : v;
    }
    return out;
  }

  // ------------------------------------------------------------ inbox
  list(userId: string, q: { unreadOnly?: boolean; page?: number; limit?: number }): Promise<Page<Notification>> {
    return this.repo.listForUser(userId, { unreadOnly: q.unreadOnly, page: q.page ?? 1, limit: q.limit ?? 20 });
  }
  unreadCount(userId: string) {
    return this.repo.unreadCount(userId);
  }
  markRead(id: string, userId: string) {
    return this.repo.markRead(id, userId);
  }
  markAllRead(userId: string) {
    return this.repo.markAllRead(userId);
  }
}
