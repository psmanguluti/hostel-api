export type Channel = 'inapp' | 'email' | 'sms';

export class DeliveryRecord {
  channel: Channel;
  status: 'sent' | 'failed' | 'skipped';
  error?: string;
  at: Date;
}

export class Notification {
  id: string;
  userId: string;
  event: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  deliveries: DeliveryRecord[];
  readAt?: Date;
  createdAt?: Date;
}
