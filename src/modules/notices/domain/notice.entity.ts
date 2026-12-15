export type NoticeStatus = 'draft' | 'scheduled' | 'published' | 'archived';

export class Notice {
  id: string;
  title: string;
  body: string;
  /** Empty = every hostel. */
  hostelIds: string[];
  /** Empty = every role. Role names, e.g. ["student"]. */
  audienceRoles: string[];
  status: NoticeStatus;
  pinned: boolean;
  /** Future time = scheduled; a job publishes it then. */
  publishAt?: Date;
  expiresAt?: Date;
  publishedAt?: Date;
  /** Send e-mail/SMS/in-app messages when published (the notice always appears in the feed). */
  notify: boolean;
  createdBy: string;
  createdAt?: Date;
  updatedAt?: Date;
}
